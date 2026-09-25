import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { EntityManager, Repository } from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import {
  AccountEntity,
  CollectionEntity,
  PersonEntity,
  PlaceEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../database/entities';
import { CurrencyService } from '../reference/currency.service';

export interface PersonDebtSummary {
  personId: string;
  name: string;
  totalLent: number;
  totalBorrowed: number;
  totalRepaid: number;
  totalWrittenOff: number;
  netBalance: number; // Positive = Contact owes user, Negative = User owes contact
}

export interface CollectionSummary {
  collectionId: string;
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  transactionCount: number;
}

export interface PlaceSummary {
  placeId: string;
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  transactionCount: number;
}

@Injectable()
export class LedgerService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(TransactionSplitSourceEntity)
    private readonly splitSourceRepository: Repository<TransactionSplitSourceEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    @InjectRepository(CollectionEntity)
    private readonly collectionRepository: Repository<CollectionEntity>,
    @InjectRepository(PlaceEntity)
    private readonly placeRepository: Repository<PlaceEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    private readonly currencyService: CurrencyService,
  ) {}

  private getTxRepo(manager?: EntityManager): Repository<TransactionEntity> {
    return manager ? manager.getRepository(TransactionEntity) : this.transactionRepository;
  }

  private getSplitRepo(manager?: EntityManager): Repository<TransactionSplitSourceEntity> {
    return manager
      ? manager.getRepository(TransactionSplitSourceEntity)
      : this.splitSourceRepository;
  }

  /**
   * Derives the dynamic net balance of a physical account from immutable transaction history.
   * Incorporates primary inflows (income, contributions), primary outflows, and secondary split source funding.
   * Strictly ignores reversed transactions.
   */
  async getAccountBalance(
    profileId: string,
    accountId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const txRepo = this.getTxRepo(manager);
    const splitRepo = this.getSplitRepo(manager);

    // 1. Inflows to account (Primary account on non-reversed INCOME, CONTRIBUTION, negative DEBT/GIFT, or positive ADJUSTMENT)
    const inflowsResult = await txRepo
      .createQueryBuilder('t')
      .select(
        `COALESCE(SUM(
          CASE
            WHEN t.type IN (:...stdInflows) THEN t.amount
            WHEN t.type = :adjType AND t.amount > 0 THEN t.amount
            WHEN t.type IN (:...negInflows) AND t.amount < 0 THEN ABS(t.amount)
            ELSE 0
          END
        ), 0)`,
        'sum',
      )
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .setParameters({
        stdInflows: [TransactionType.INCOME, TransactionType.CONTRIBUTION],
        negInflows: [TransactionType.DEBT, TransactionType.GIFT],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const inflows = new Decimal(inflowsResult?.sum || '0');

    // 2. Primary Outflows (where no split sources exist)
    const primaryOutflowsResult = await txRepo
      .createQueryBuilder('t')
      .leftJoin('t.splitSources', 'ss')
      .select(
        `COALESCE(SUM(
          CASE
            WHEN t.type IN (:...stdOutflows) THEN ABS(t.amount)
            WHEN t.type = :adjType AND t.amount < 0 THEN ABS(t.amount)
            ELSE 0
          END
        ), 0)`,
        'sum',
      )
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('ss.id IS NULL') // No split sources
      .andWhere(
        '((t.type IN (:...stdOutflows) AND t.amount > 0) OR (t.type = :adjType AND t.amount < 0))',
      )
      .setParameters({
        stdOutflows: [
          TransactionType.EXPENSE,
          TransactionType.TRANSFER,
          TransactionType.DEBT,
          TransactionType.GIFT,
        ],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const primaryOutflows = new Decimal(primaryOutflowsResult?.sum || '0');

    // 3. Split Outflows (where this account was a funding split source)
    const splitOutflowsResult = await splitRepo
      .createQueryBuilder('ss')
      .innerJoin('ss.transaction', 't')
      .select('COALESCE(SUM(ss.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('ss.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .getRawOne();

    const splitOutflows = new Decimal(splitOutflowsResult?.sum || '0');
    const rawBalance = inflows.minus(primaryOutflows).minus(splitOutflows).toNumber();

    const account = await (manager
      ? manager.getRepository(AccountEntity)
      : this.accountRepository
    ).findOne({
      where: { id: accountId, profileId },
      select: { currency: true },
    });

    return account
      ? this.currencyService.round(rawBalance, account.currency)
      : Number(rawBalance.toFixed(2));
  }

  /**
   * Batched retrieval of all account balances for a profile space.
   * Eliminates N+1 query loops on dashboard loads.
   */
  async getAccountBalances(
    profileId: string,
    manager?: EntityManager,
  ): Promise<Map<string, number>> {
    const txRepo = this.getTxRepo(manager);
    const splitRepo = this.getSplitRepo(manager);

    const primaryResults: Array<{ account_id: string; net: string }> = await txRepo
      .createQueryBuilder('t')
      .leftJoin('t.splitSources', 'ss')
      .select('t.account_id', 'account_id')
      .addSelect(
        `COALESCE(SUM(
          CASE
            WHEN t.type IN (:...stdInflows) THEN t.amount
            WHEN t.type = :adjType AND t.amount > 0 THEN t.amount
            WHEN t.type IN (:...negInflows) AND t.amount < 0 THEN ABS(t.amount)
            WHEN ss.id IS NULL AND t.type IN (:...stdOutflows) AND t.amount > 0 THEN -ABS(t.amount)
            WHEN ss.id IS NULL AND t.type = :adjType AND t.amount < 0 THEN -ABS(t.amount)
            ELSE 0
          END
        ), 0)`,
        'net',
      )
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .groupBy('t.account_id')
      .setParameters({
        stdInflows: [TransactionType.INCOME, TransactionType.CONTRIBUTION],
        negInflows: [TransactionType.DEBT, TransactionType.GIFT],
        stdOutflows: [
          TransactionType.EXPENSE,
          TransactionType.TRANSFER,
          TransactionType.DEBT,
          TransactionType.GIFT,
        ],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawMany();

    const splitResults: Array<{ account_id: string; sum: string }> = await splitRepo
      .createQueryBuilder('ss')
      .innerJoin('ss.transaction', 't')
      .select('ss.account_id', 'account_id')
      .addSelect('COALESCE(SUM(ss.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .groupBy('ss.account_id')
      .getRawMany();

    const splitMap = new Map<string, Decimal>();
    for (const r of splitResults) {
      splitMap.set(r.account_id, new Decimal(r.sum || '0'));
    }

    const accounts = await (manager
      ? manager.getRepository(AccountEntity)
      : this.accountRepository
    ).find({
      where: { profileId },
      select: { id: true, currency: true },
    });

    const balanceMap = new Map<string, number>();
    const accountCurrencyMap = new Map(accounts.map((a) => [a.id, a.currency]));

    for (const r of primaryResults) {
      const net = new Decimal(r.net || '0');
      const splits = splitMap.get(r.account_id) || new Decimal(0);
      const raw = net.minus(splits).toNumber();
      const curr = accountCurrencyMap.get(r.account_id) || 'USD';
      balanceMap.set(r.account_id, this.currencyService.round(raw, curr));
    }

    for (const acc of accounts) {
      if (!balanceMap.has(acc.id)) {
        balanceMap.set(acc.id, 0);
      }
    }

    return balanceMap;
  }

  /**
   * Derives the dynamic net balance of a logical fund bucket.
   * Incorporates contributions, incomes, fund transfers, and adjustments.
   */
  async getFundBalance(
    profileId: string,
    fundId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const txRepo = this.getTxRepo(manager);

    const fundInflowsResult = await txRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('(t.type IN (:...inflowTypes) OR (t.type = :adjType AND t.amount > 0))', {
        inflowTypes: [TransactionType.CONTRIBUTION, TransactionType.INCOME],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundInflows = new Decimal(fundInflowsResult?.sum || '0');

    const fundOutflowsResult = await txRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(ABS(t.amount)), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere(
        '((t.type IN (:...outflowTypes) AND t.amount > 0) OR (t.type = :adjType AND t.amount < 0))',
        {
          outflowTypes: [TransactionType.EXPENSE, TransactionType.TRANSFER],
          adjType: TransactionType.ADJUSTMENT,
        },
      )
      .getRawOne();

    const fundOutflows = new Decimal(fundOutflowsResult?.sum || '0');

    return fundInflows.minus(fundOutflows).toNumber();
  }

  /**
   * Batched retrieval of all fund balances for a profile space.
   */
  async getFundBalances(profileId: string, manager?: EntityManager): Promise<Map<string, number>> {
    const txRepo = this.getTxRepo(manager);

    const results: Array<{ fund_id: string; net: string }> = await txRepo
      .createQueryBuilder('t')
      .select('t.fund_id', 'fund_id')
      .addSelect(
        `COALESCE(SUM(
          CASE
            WHEN t.type IN (:...inflowTypes) OR (t.type = :adjType AND t.amount > 0) THEN t.amount
            WHEN (t.type IN (:...outflowTypes) AND t.amount > 0) OR (t.type = :adjType AND t.amount < 0) THEN -ABS(t.amount)
            ELSE 0
          END
        ), 0)`,
        'net',
      )
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id IS NOT NULL')
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .groupBy('t.fund_id')
      .setParameters({
        inflowTypes: [TransactionType.CONTRIBUTION, TransactionType.INCOME],
        outflowTypes: [TransactionType.EXPENSE, TransactionType.TRANSFER],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawMany();

    const balanceMap = new Map<string, number>();
    for (const r of results) {
      balanceMap.set(r.fund_id, new Decimal(r.net || '0').toNumber());
    }

    return balanceMap;
  }

  /**
   * Derives the dynamic net balance of a logical fund bucket within a specific physical account.
   */
  async getFundBalanceInAccount(
    profileId: string,
    fundId: string,
    accountId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const txRepo = this.getTxRepo(manager);

    const fundInflowsResult = await txRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('(t.type IN (:...inflowTypes) OR (t.type = :adjType AND t.amount > 0))', {
        inflowTypes: [TransactionType.CONTRIBUTION, TransactionType.INCOME],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundInflows = new Decimal(fundInflowsResult?.sum || '0');

    const fundOutflowsResult = await txRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(ABS(t.amount)), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere(
        '((t.type IN (:...outflowTypes) AND t.amount > 0) OR (t.type = :adjType AND t.amount < 0))',
        {
          outflowTypes: [TransactionType.EXPENSE, TransactionType.TRANSFER],
          adjType: TransactionType.ADJUSTMENT,
        },
      )
      .getRawOne();

    const fundOutflows = new Decimal(fundOutflowsResult?.sum || '0');
    const rawBalance = fundInflows.minus(fundOutflows).toNumber();

    const account = await (manager
      ? manager.getRepository(AccountEntity)
      : this.accountRepository
    ).findOne({
      where: { id: accountId, profileId },
      select: { currency: true },
    });

    return account
      ? this.currencyService.round(rawBalance, account.currency)
      : Number(rawBalance.toFixed(2));
  }

  /**
   * Dynamically aggregates person debt summary for a contact.
   * Enforces:
   * - Gift Neutrality Rule: Transactions typed as GIFT are excluded from debt calculations.
   * - Write-Off Rule: WRITE_OFF transactions explicitly forgive outstanding debt.
   * - Preserves debt integrity regardless of transaction archiving (People & Debt.md §6).
   */
  async getPersonDebtSummary(
    profileId: string,
    personId: string,
    manager?: EntityManager,
  ): Promise<PersonDebtSummary> {
    const personRepo = manager ? manager.getRepository(PersonEntity) : this.personRepository;
    const txRepo = this.getTxRepo(manager);

    const person = await personRepo.findOne({
      where: { id: personId, profileId },
    });

    if (!person) {
      throw new NotFoundException(`Person with ID '${personId}' not found`);
    }

    const transactions = await txRepo
      .createQueryBuilder('t')
      .innerJoin('t.people', 'p')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('p.id = :personId', { personId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .getMany();

    let totalLent = new Decimal(0);
    let totalBorrowed = new Decimal(0);
    let totalRepaid = new Decimal(0);
    let totalWrittenOff = new Decimal(0);

    for (const tx of transactions) {
      const amount = new Decimal(tx.amount || '0');

      if (tx.type === TransactionType.GIFT) {
        continue;
      }

      if (tx.type === TransactionType.DEBT) {
        if (amount.isPositive()) {
          totalLent = totalLent.plus(amount);
        } else {
          totalBorrowed = totalBorrowed.plus(amount.abs());
        }
      } else if (tx.type === TransactionType.TRANSFER || tx.type === TransactionType.ADJUSTMENT) {
        if (amount.isPositive()) {
          totalRepaid = totalRepaid.plus(amount);
        } else {
          totalRepaid = totalRepaid.minus(amount.abs());
        }
      } else if (tx.type === TransactionType.WRITE_OFF) {
        totalWrittenOff = totalWrittenOff.plus(amount);
      }
    }

    const netBalance = totalLent.minus(totalBorrowed).minus(totalRepaid).minus(totalWrittenOff);

    return {
      personId: person.id,
      name: person.name,
      totalLent: totalLent.toNumber(),
      totalBorrowed: totalBorrowed.toNumber(),
      totalRepaid: totalRepaid.toNumber(),
      totalWrittenOff: totalWrittenOff.toNumber(),
      netBalance: netBalance.toNumber(),
    };
  }

  /**
   * Batched aggregate of all debts across all contacts in a profile.
   * Single-query performance optimization for Dashboard.
   */
  async getAllPeopleDebtSummary(
    profileId: string,
    manager?: EntityManager,
  ): Promise<{ totalOwedToMe: number; totalIOwe: number; netDebt: number }> {
    const txRepo = this.getTxRepo(manager);

    const transactions = await txRepo
      .createQueryBuilder('t')
      .innerJoinAndSelect('t.people', 'p')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .getMany();

    const personMap = new Map<
      string,
      { lent: Decimal; borrowed: Decimal; repaid: Decimal; writtenOff: Decimal }
    >();

    for (const tx of transactions) {
      if (!tx.people || tx.people.length === 0) continue;
      const amount = new Decimal(tx.amount || '0');
      if (tx.type === TransactionType.GIFT) continue;

      for (const person of tx.people) {
        let entry = personMap.get(person.id);
        if (!entry) {
          entry = {
            lent: new Decimal(0),
            borrowed: new Decimal(0),
            repaid: new Decimal(0),
            writtenOff: new Decimal(0),
          };
          personMap.set(person.id, entry);
        }

        if (tx.type === TransactionType.DEBT) {
          if (amount.isPositive()) {
            entry.lent = entry.lent.plus(amount);
          } else {
            entry.borrowed = entry.borrowed.plus(amount.abs());
          }
        } else if (tx.type === TransactionType.TRANSFER || tx.type === TransactionType.ADJUSTMENT) {
          if (amount.isPositive()) {
            entry.repaid = entry.repaid.plus(amount);
          } else {
            entry.repaid = entry.repaid.minus(amount.abs());
          }
        } else if (tx.type === TransactionType.WRITE_OFF) {
          entry.writtenOff = entry.writtenOff.plus(amount);
        }
      }
    }

    let totalOwedToMe = new Decimal(0);
    let totalIOwe = new Decimal(0);

    for (const entry of personMap.values()) {
      const net = entry.lent.minus(entry.borrowed).minus(entry.repaid).minus(entry.writtenOff);
      if (net.isPositive()) {
        totalOwedToMe = totalOwedToMe.plus(net);
      } else if (net.isNegative()) {
        totalIOwe = totalIOwe.plus(net.abs());
      }
    }

    return {
      totalOwedToMe: totalOwedToMe.toNumber(),
      totalIOwe: totalIOwe.toNumber(),
      netDebt: totalOwedToMe.minus(totalIOwe).toNumber(),
    };
  }

  /**
   * Dynamically aggregates financial metrics for a Collection.
   */
  async getCollectionSummary(
    profileId: string,
    collectionId: string,
    manager?: EntityManager,
  ): Promise<CollectionSummary> {
    const collectionRepo = manager
      ? manager.getRepository(CollectionEntity)
      : this.collectionRepository;
    const txRepo = this.getTxRepo(manager);

    const collection = await collectionRepo.findOne({
      where: { id: collectionId, profileId },
    });

    if (!collection) {
      throw new NotFoundException(`Collection with ID '${collectionId}' not found`);
    }

    const transactions = await txRepo.find({
      where: { profileId, collectionId, isReversed: false },
    });

    let totalIncome = new Decimal(0);
    let totalExpense = new Decimal(0);

    for (const tx of transactions) {
      const amount = new Decimal(tx.amount || '0');
      if (tx.type === TransactionType.INCOME) {
        totalIncome = totalIncome.plus(amount);
      } else if (tx.type === TransactionType.EXPENSE) {
        totalExpense = totalExpense.plus(amount);
      }
    }

    return {
      collectionId: collection.id,
      totalIncome: totalIncome.toNumber(),
      totalExpense: totalExpense.toNumber(),
      netAmount: totalIncome.minus(totalExpense).toNumber(),
      transactionCount: transactions.length,
    };
  }

  /**
   * Dynamically aggregates financial metrics for a Place.
   */
  async getPlaceSummary(
    profileId: string,
    placeId: string,
    manager?: EntityManager,
  ): Promise<PlaceSummary> {
    const placeRepo = manager ? manager.getRepository(PlaceEntity) : this.placeRepository;
    const txRepo = this.getTxRepo(manager);

    const place = await placeRepo.findOne({
      where: { id: placeId, profileId },
    });

    if (!place) {
      throw new NotFoundException(`Place with ID '${placeId}' not found`);
    }

    const transactions = await txRepo.find({
      where: { profileId, placeId, isReversed: false },
    });

    let totalIncome = new Decimal(0);
    let totalExpense = new Decimal(0);

    for (const tx of transactions) {
      const amount = new Decimal(tx.amount || '0');
      if (tx.type === TransactionType.INCOME) {
        totalIncome = totalIncome.plus(amount);
      } else if (tx.type === TransactionType.EXPENSE) {
        totalExpense = totalExpense.plus(amount);
      }
    }

    return {
      placeId: place.id,
      totalIncome: totalIncome.toNumber(),
      totalExpense: totalExpense.toNumber(),
      netAmount: totalIncome.minus(totalExpense).toNumber(),
      transactionCount: transactions.length,
    };
  }
}
