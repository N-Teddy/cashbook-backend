import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import {
  AccountEntity,
  CollectionEntity,
  PersonEntity,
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
    const txRepo = manager ? manager.getRepository(TransactionEntity) : this.transactionRepository;
    const splitRepo = manager
      ? manager.getRepository(TransactionSplitSourceEntity)
      : this.splitSourceRepository;

    // 1. Inflows to account (Primary account on non-reversed INCOME or positive ADJUSTMENT)
    const inflowsResult = await txRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('(t.type IN (:...inflowTypes) OR (t.type = :adjType AND t.amount > 0))', {
        inflowTypes: [TransactionType.INCOME, TransactionType.CONTRIBUTION],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const inflows = new Decimal(inflowsResult?.sum || '0');

    // 2. Primary Outflows (where no split sources exist)
    const primaryOutflowsResult = await txRepo
      .createQueryBuilder('t')
      .leftJoin('t.splitSources', 'ss')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('ss.id IS NULL') // No split sources
      .andWhere('(t.type IN (:...outflowTypes) OR (t.type = :adjType AND t.amount < 0))', {
        outflowTypes: [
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

    const splitOutflows = parseFloat(splitOutflowsResult?.sum || '0');
    const rawBalance = inflows - primaryOutflows - splitOutflows;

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
   * Derives the dynamic net balance of a logical fund bucket.
   * Incorporates contributions, incomes, fund transfers, and adjustments.
   */
  async getFundBalance(
    profileId: string,
    fundId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const txRepo = manager ? manager.getRepository(TransactionEntity) : this.transactionRepository;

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
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('(t.type IN (:...outflowTypes) OR (t.type = :adjType AND t.amount < 0))', {
        outflowTypes: [TransactionType.EXPENSE, TransactionType.TRANSFER],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundOutflows = new Decimal(fundOutflowsResult?.sum || '0');

    return fundInflows.minus(fundOutflows).toNumber();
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
    const txRepo = manager ? manager.getRepository(TransactionEntity) : this.transactionRepository;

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
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('(t.type IN (:...outflowTypes) OR (t.type = :adjType AND t.amount < 0))', {
        outflowTypes: [TransactionType.EXPENSE, TransactionType.TRANSFER],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundOutflows = parseFloat(fundOutflowsResult?.sum || '0');
    const rawBalance = fundInflows - fundOutflows;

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
   */
  async getPersonDebtSummary(
    profileId: string,
    personId: string,
    manager?: EntityManager,
  ): Promise<PersonDebtSummary> {
    const personRepo = manager ? manager.getRepository(PersonEntity) : this.personRepository;
    const txRepo = manager ? manager.getRepository(TransactionEntity) : this.transactionRepository;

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
      .andWhere('t.archived_at IS NULL')
      .getMany();

    let totalLent = new Decimal(0);
    let totalBorrowed = new Decimal(0);
    let totalRepaid = new Decimal(0);
    let totalWrittenOff = new Decimal(0);

    for (const tx of transactions) {
      const amount = new Decimal(tx.amount || '0');

      // GIFT neutrality: ignore completely for net debt balance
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
    const txRepo = manager ? manager.getRepository(TransactionEntity) : this.transactionRepository;

    const collection = await collectionRepo.findOne({
      where: { id: collectionId, profileId },
    });

    if (!collection) {
      throw new NotFoundException(`Collection with ID '${collectionId}' not found`);
    }

    const transactions = await txRepo.find({
      where: { profileId, collectionId, isReversed: false, archivedAt: IsNull() },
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
}
