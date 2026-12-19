import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { EntityManager, In, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import { NotFoundAppException } from '../../../common/exceptions/app.exception';
import { endDateExclusive } from '../../../common/utils/time.util';
import {
  AccountEntity,
  CollectionEntity,
  PersonEntity,
  PlaceEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../../database/entities';
import { CurrencyService } from '../../reference/services/currency.service';

export interface PersonDebtSummary {
  personId: string;
  name: string;
  totalLent: number;
  totalBorrowed: number;
  totalRepaid: number;
  totalWrittenOff: number;
  netBalance: number; // Positive = Contact owes user, Negative = User owes contact
}

interface Summary {
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  transactionCount: number;
  /** Expenses per category (null = uncategorized), largest first. */
  byCategory: { categorySlug: string | null; amount: number }[];
  /** Expenses per account, largest first. */
  byAccount: { accountId: string | null; amount: number }[];
  /** Expenses per place (null = no place), largest first. */
  byPlace: { placeId: string | null; amount: number }[];
  /** Income per account, largest first. */
  incomeByAccount: { accountId: string | null; amount: number }[];
}

/** Optional date range of a summary (ISO dates, inclusive). */
export interface SummaryRange {
  startDate?: string;
  endDate?: string;
}

export interface CollectionSummary extends Summary {
  collectionId: string;
}

export interface PlaceSummary extends Summary {
  placeId: string;
}

interface DebtTotals {
  lent: Decimal;
  borrowed: Decimal;
  repaid: Decimal;
  writtenOff: Decimal;
  count: number;
}

/** Only live ledger rows count: originals that were reversed and the reversal rows both net to zero. */
const ACTIVE = 't.is_reversed = false AND t.reverses_transaction_id IS NULL';

/**
 * Signed effect of a transaction on its primary account.
 * Outflows paid through split sources are charged to the split accounts instead (see splits query).
 */
const ACCOUNT_NET_SQL = `CASE
  WHEN t.type IN (:...accInflows) THEN t.amount
  WHEN t.type = :adjType THEN t.amount
  WHEN t.type IN (:...negInflows) AND t.amount < 0 THEN -t.amount
  WHEN t.type IN (:...accOutflows) AND t.amount > 0
    AND NOT EXISTS (SELECT 1 FROM transaction_split_sources s WHERE s.transaction_id = t.id)
    THEN -t.amount
  ELSE 0
END`;

/** Signed effect of a transaction on its fund. Debts and gifts: positive = money out, negative = in. */
const FUND_NET_SQL = `CASE
  WHEN t.type IN (:...fundInflows) THEN t.amount
  WHEN t.type = :adjType THEN t.amount
  WHEN t.type IN (:...fundOutflows) AND t.amount > 0 THEN -t.amount
  WHEN t.type IN (:...negInflows) THEN -t.amount
  ELSE 0
END`;

const LEDGER_PARAMS = {
  accInflows: [TransactionType.INCOME, TransactionType.CONTRIBUTION],
  negInflows: [TransactionType.DEBT, TransactionType.GIFT],
  accOutflows: [
    TransactionType.EXPENSE,
    TransactionType.TRANSFER,
    TransactionType.DEBT,
    TransactionType.GIFT,
  ],
  fundInflows: [TransactionType.CONTRIBUTION, TransactionType.INCOME],
  fundOutflows: [TransactionType.EXPENSE, TransactionType.TRANSFER],
  adjType: TransactionType.ADJUSTMENT,
};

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

  private repo<T extends object>(
    entity: new () => T,
    fallback: Repository<T>,
    manager?: EntityManager,
  ): Repository<T> {
    return manager ? manager.getRepository(entity) : fallback;
  }

  /** Derives the net balance of one physical account from immutable transaction history. */
  async getAccountBalance(
    profileId: string,
    accountId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const balances = await this.getAccountBalances(profileId, manager, accountId);
    return balances.get(accountId) ?? 0;
  }

  /** Balances of all accounts in a profile (or just one, when accountId is given). */
  async getAccountBalances(
    profileId: string,
    manager?: EntityManager,
    accountId?: string,
  ): Promise<Map<string, number>> {
    const txRepo = this.repo(TransactionEntity, this.transactionRepository, manager);
    const splitRepo = this.repo(TransactionSplitSourceEntity, this.splitSourceRepository, manager);
    const accountRepo = this.repo(AccountEntity, this.accountRepository, manager);

    const primaryQb = txRepo
      .createQueryBuilder('t')
      .select('t.account_id', 'id')
      .addSelect(`COALESCE(SUM(${ACCOUNT_NET_SQL}), 0)`, 'net')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere(ACTIVE)
      .groupBy('t.account_id')
      .setParameters(LEDGER_PARAMS);

    const splitQb = splitRepo
      .createQueryBuilder('ss')
      .innerJoin('ss.transaction', 't')
      .select('ss.account_id', 'id')
      .addSelect('COALESCE(SUM(ss.amount), 0)', 'net')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere(ACTIVE)
      .groupBy('ss.account_id');

    if (accountId) {
      primaryQb.andWhere('t.account_id = :accountId', { accountId });
      splitQb.andWhere('ss.account_id = :accountId', { accountId });
    }

    const [primary, splits, accounts] = await Promise.all([
      primaryQb.getRawMany<{ id: string; net: string }>(),
      splitQb.getRawMany<{ id: string; net: string }>(),
      accountRepo.find({
        where: accountId ? { id: accountId, profileId } : { profileId },
        select: { id: true, currency: true },
      }),
    ]);

    const primaryMap = new Map(primary.map((r) => [r.id, new Decimal(r.net || '0')]));
    const splitMap = new Map(splits.map((r) => [r.id, new Decimal(r.net || '0')]));

    // Iterate accounts, not query rows: an account funded only through splits still gets its outflows.
    const balanceMap = new Map<string, number>();
    for (const acc of accounts) {
      const raw = (primaryMap.get(acc.id) ?? new Decimal(0))
        .minus(splitMap.get(acc.id) ?? new Decimal(0))
        .toNumber();
      balanceMap.set(acc.id, this.currencyService.round(raw, acc.currency));
    }
    return balanceMap;
  }

  /** Net fund amounts, filtered by fund and/or account, grouped by fund or by account. */
  private async fundNet(
    profileId: string,
    groupBy: 'fund_id' | 'account_id',
    filter: { fundId?: string; accountId?: string },
    manager?: EntityManager,
  ): Promise<Map<string, Decimal>> {
    const qb = this.repo(TransactionEntity, this.transactionRepository, manager)
      .createQueryBuilder('t')
      .select(`t.${groupBy}`, 'id')
      .addSelect(`COALESCE(SUM(${FUND_NET_SQL}), 0)`, 'net')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id IS NOT NULL')
      .andWhere(ACTIVE)
      .groupBy(`t.${groupBy}`)
      .setParameters(LEDGER_PARAMS);

    if (filter.fundId) qb.andWhere('t.fund_id = :fundId', { fundId: filter.fundId });
    if (filter.accountId) qb.andWhere('t.account_id = :accountId', { accountId: filter.accountId });

    const rows = await qb.getRawMany<{ id: string; net: string }>();
    return new Map(rows.map((r) => [r.id, new Decimal(r.net || '0')]));
  }

  async getFundBalance(
    profileId: string,
    fundId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const net = await this.fundNet(profileId, 'fund_id', { fundId }, manager);
    return (net.get(fundId) ?? new Decimal(0)).toNumber();
  }

  async getFundBalances(profileId: string, manager?: EntityManager): Promise<Map<string, number>> {
    const net = await this.fundNet(profileId, 'fund_id', {}, manager);
    return new Map([...net].map(([id, value]) => [id, value.toNumber()]));
  }

  /** How many accounts hold a non-zero share of each fund (fundId -> count). */
  async getFundAccountCounts(profileId: string): Promise<Map<string, number>> {
    const rows = await this.transactionRepository
      .createQueryBuilder('t')
      .select('t.fund_id', 'fundId')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id IS NOT NULL')
      .andWhere(ACTIVE)
      .groupBy('t.fund_id')
      .addGroupBy('t.account_id')
      .having(`SUM(${FUND_NET_SQL}) <> 0`)
      .setParameters(LEDGER_PARAMS)
      .getRawMany<{ fundId: string }>();
    const counts = new Map<string, number>();
    for (const { fundId } of rows) counts.set(fundId, (counts.get(fundId) ?? 0) + 1);
    return counts;
  }

  /**
   * Cash in an account that no fund claims: account balance minus each fund's positive share of it.
   * An overspent fund (negative share) does not free up cash for others.
   */
  async getUnassignedBalance(
    profileId: string,
    accountId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const [accountBalance, perFund] = await Promise.all([
      this.getAccountBalance(profileId, accountId, manager),
      this.fundNet(profileId, 'fund_id', { accountId }, manager),
    ]);
    const assigned = [...perFund.values()].reduce(
      (sum, v) => (v.gt(0) ? sum.plus(v) : sum),
      new Decimal(0),
    );
    return new Decimal(accountBalance).minus(assigned).toNumber();
  }

  /**
   * Money set aside in funds per account (accountId -> amount): the sum of each fund's positive
   * share there, the same rule as getUnassignedBalance. Accounts with nothing allocated are absent.
   */
  async getAllocatedBalances(
    profileId: string,
    manager?: EntityManager,
    accountId?: string,
  ): Promise<Map<string, number>> {
    const qb = this.repo(TransactionEntity, this.transactionRepository, manager)
      .createQueryBuilder('t')
      .select('t.account_id', 'accountId')
      .addSelect(`COALESCE(SUM(${FUND_NET_SQL}), 0)`, 'net')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id IS NOT NULL')
      .andWhere(ACTIVE)
      .groupBy('t.account_id')
      .addGroupBy('t.fund_id')
      .setParameters(LEDGER_PARAMS);
    if (accountId) qb.andWhere('t.account_id = :accountId', { accountId });

    const totals = new Map<string, Decimal>();
    for (const row of await qb.getRawMany<{ accountId: string; net: string }>()) {
      const net = new Decimal(row.net || '0');
      if (net.gt(0))
        totals.set(row.accountId, (totals.get(row.accountId) ?? new Decimal(0)).plus(net));
    }
    return new Map([...totals].map(([id, v]) => [id, v.toNumber()]));
  }

  /** Net balance of a fund held inside one physical account. */
  async getFundBalanceInAccount(
    profileId: string,
    fundId: string,
    accountId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const breakdown = await this.getFundAccountBreakdown(profileId, fundId, manager, accountId);
    return breakdown.get(accountId) ?? 0;
  }

  /** How a fund's balance is spread over physical accounts (accountId -> amount). */
  async getFundAccountBreakdown(
    profileId: string,
    fundId: string,
    manager?: EntityManager,
    accountId?: string,
  ): Promise<Map<string, number>> {
    const net = await this.fundNet(profileId, 'account_id', { fundId, accountId }, manager);
    if (net.size === 0) return new Map();

    const accounts = await this.repo(AccountEntity, this.accountRepository, manager).find({
      where: { id: In([...net.keys()]), profileId },
      select: { id: true, currency: true },
      withDeleted: true,
    });
    const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));

    return new Map(
      [...net].map(([id, value]) => {
        const currency = currencyOf.get(id);
        const raw = value.toNumber();
        return [id, currency ? this.currencyService.round(raw, currency) : raw];
      }),
    );
  }

  /**
   * Debt totals per contact.
   * - Gift Neutrality Rule: GIFT rows never count.
   * - Write-Off Rule: WRITE_OFF rows forgive debt in the direction of their sign.
   * - Archived transactions still count (People & Debt.md §6).
   */
  private async debtTotals(
    profileId: string,
    manager?: EntityManager,
    personId?: string,
  ): Promise<Map<string, DebtTotals>> {
    const qb = this.repo(TransactionEntity, this.transactionRepository, manager)
      .createQueryBuilder('t')
      .innerJoin('t.people', 'p')
      .select('p.id', 'id')
      .addSelect(
        'COALESCE(SUM(CASE WHEN t.type = :debt AND t.amount > 0 THEN t.amount ELSE 0 END), 0)',
        'lent',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN t.type = :debt AND t.amount < 0 THEN -t.amount ELSE 0 END), 0)',
        'borrowed',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN t.type IN (:...repayTypes) THEN t.amount ELSE 0 END), 0)',
        'repaid',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN t.type = :writeOff THEN t.amount ELSE 0 END), 0)',
        'written_off',
      )
      .addSelect('COUNT(DISTINCT t.id)', 'count')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere(ACTIVE)
      .groupBy('p.id')
      .setParameters({
        debt: TransactionType.DEBT,
        repayTypes: [TransactionType.TRANSFER, TransactionType.ADJUSTMENT],
        writeOff: TransactionType.WRITE_OFF,
      });

    if (personId) qb.andWhere('p.id = :personId', { personId });

    const rows = await qb.getRawMany<{
      id: string;
      lent: string;
      borrowed: string;
      repaid: string;
      written_off: string;
      count: string;
    }>();

    return new Map(
      rows.map((r) => [
        r.id,
        {
          lent: new Decimal(r.lent),
          borrowed: new Decimal(r.borrowed),
          repaid: new Decimal(r.repaid),
          writtenOff: new Decimal(r.written_off),
          count: Number(r.count),
        },
      ]),
    );
  }

  private static net(d: DebtTotals): Decimal {
    return d.lent.minus(d.borrowed).minus(d.repaid).minus(d.writtenOff);
  }

  async getPersonDebtSummary(
    profileId: string,
    personId: string,
    manager?: EntityManager,
  ): Promise<PersonDebtSummary> {
    const person = await this.repo(PersonEntity, this.personRepository, manager).findOne({
      where: { id: personId, profileId },
    });

    if (!person) {
      throw new NotFoundAppException(ErrorCode.PERSON_NOT_FOUND);
    }

    const zero = new Decimal(0);
    const totals = (await this.debtTotals(profileId, manager, personId)).get(personId) ?? {
      lent: zero,
      borrowed: zero,
      repaid: zero,
      writtenOff: zero,
      count: 0,
    };

    return {
      personId: person.id,
      name: person.name,
      totalLent: totals.lent.toNumber(),
      totalBorrowed: totals.borrowed.toNumber(),
      totalRepaid: totals.repaid.toNumber(),
      totalWrittenOff: totals.writtenOff.toNumber(),
      netBalance: LedgerService.net(totals).toNumber(),
    };
  }

  /** Net balance and live entry count per person (people without entries are absent). */
  async getPeopleBalances(
    profileId: string,
    personId?: string,
  ): Promise<Map<string, { netBalance: number; transactionCount: number }>> {
    const totals = await this.debtTotals(profileId, undefined, personId);
    return new Map(
      [...totals].map(([id, t]) => [
        id,
        { netBalance: LedgerService.net(t).toNumber(), transactionCount: t.count },
      ]),
    );
  }

  async getAllPeopleDebtSummary(
    profileId: string,
    manager?: EntityManager,
  ): Promise<{ totalOwedToMe: number; totalIOwe: number; netDebt: number }> {
    let totalOwedToMe = new Decimal(0);
    let totalIOwe = new Decimal(0);

    for (const totals of (await this.debtTotals(profileId, manager)).values()) {
      const net = LedgerService.net(totals);
      if (net.isPositive() && !net.isZero()) {
        totalOwedToMe = totalOwedToMe.plus(net);
      } else if (net.isNegative() && !net.isZero()) {
        totalIOwe = totalIOwe.plus(net.abs());
      }
    }

    return {
      totalOwedToMe: totalOwedToMe.toNumber(),
      totalIOwe: totalIOwe.toNumber(),
      netDebt: totalOwedToMe.minus(totalIOwe).toNumber(),
    };
  }

  /** Income/expense totals for transactions tagged with one collection or place. */
  private async summarize(
    profileId: string,
    column: 'collection_id' | 'place_id',
    id: string,
    manager?: EntityManager,
    range: SummaryRange = {},
  ): Promise<Summary> {
    const base = () => {
      const qb = this.repo(TransactionEntity, this.transactionRepository, manager)
        .createQueryBuilder('t')
        .where('t.profile_id = :profileId', { profileId })
        .andWhere(`t.${column} = :id`, { id })
        .andWhere(ACTIVE)
        .setParameters({ income: TransactionType.INCOME, expense: TransactionType.EXPENSE });
      if (range.startDate) qb.andWhere('t.date >= :start', { start: range.startDate });
      if (range.endDate) qb.andWhere('t.date < :end', { end: endDateExclusive(range.endDate) });
      return qb;
    };
    const [row, groups] = await Promise.all([
      base()
        .select('COALESCE(SUM(CASE WHEN t.type = :income THEN t.amount ELSE 0 END), 0)', 'income')
        .addSelect(
          'COALESCE(SUM(CASE WHEN t.type = :expense THEN t.amount ELSE 0 END), 0)',
          'expense',
        )
        .addSelect('COUNT(*)', 'count')
        .getRawOne<{ income: string; expense: string; count: string }>(),
      // One grouped pass; the breakdowns below are sums over its rows.
      base()
        .select('t.type', 'type')
        .addSelect('t.category_slug', 'slug')
        .addSelect('t.account_id', 'account')
        .addSelect('t.place_id', 'place')
        .addSelect('SUM(t.amount)', 'amount')
        .andWhere('t.type IN (:income, :expense)')
        .groupBy('t.type')
        .addGroupBy('t.category_slug')
        .addGroupBy('t.account_id')
        .addGroupBy('t.place_id')
        .getRawMany<{
          type: TransactionType;
          slug: string | null;
          account: string | null;
          place: string | null;
          amount: string;
        }>(),
    ]);
    const by = <K extends string>(
      type: TransactionType,
      key: 'slug' | 'account' | 'place',
      name: K,
    ): ({ amount: number } & Record<K, string | null>)[] => {
      const sums = new Map<string | null, Decimal>();
      for (const g of groups.filter((x) => x.type === type))
        sums.set(g[key], (sums.get(g[key]) ?? new Decimal(0)).plus(g.amount));
      return [...sums]
        .sort((a, b) => b[1].comparedTo(a[1]))
        .map(
          ([k, v]) =>
            ({ [name]: k, amount: v.toNumber() }) as { amount: number } & Record<K, string | null>,
        );
    };

    const income = new Decimal(row?.income ?? '0');
    const expense = new Decimal(row?.expense ?? '0');
    return {
      totalIncome: income.toNumber(),
      totalExpense: expense.toNumber(),
      netAmount: income.minus(expense).toNumber(),
      transactionCount: Number(row?.count ?? 0),
      byCategory: by(TransactionType.EXPENSE, 'slug', 'categorySlug'),
      byAccount: by(TransactionType.EXPENSE, 'account', 'accountId'),
      byPlace: by(TransactionType.EXPENSE, 'place', 'placeId'),
      incomeByAccount: by(TransactionType.INCOME, 'account', 'accountId'),
    };
  }

  /** Live transaction count and last date per place or collection (id -> usage). */
  async getUsage(
    profileId: string,
    column: 'collection_id' | 'place_id' | 'template_id',
    manager?: EntityManager,
  ): Promise<Map<string, { count: number; lastUsedAt: string; spent: number }>> {
    const rows = await this.repo(TransactionEntity, this.transactionRepository, manager)
      .createQueryBuilder('t')
      .select(`t.${column}`, 'id')
      .addSelect('COUNT(*)', 'count')
      .addSelect('MAX(t.date)', 'last')
      .addSelect('COALESCE(SUM(CASE WHEN t.type = :expense THEN t.amount ELSE 0 END), 0)', 'spent')
      .setParameter('expense', TransactionType.EXPENSE)
      .where('t.profile_id = :profileId', { profileId })
      .andWhere(`t.${column} IS NOT NULL`)
      .andWhere(ACTIVE)
      .groupBy(`t.${column}`)
      .getRawMany<{ id: string; count: string; last: Date | string; spent: string }>();
    return new Map(
      rows.map((r) => [
        r.id,
        {
          count: Number(r.count),
          lastUsedAt: new Date(r.last).toISOString(),
          spent: new Decimal(r.spent).toNumber(),
        },
      ]),
    );
  }

  async getCollectionSummary(
    profileId: string,
    collectionId: string,
    manager?: EntityManager,
    range?: SummaryRange,
  ): Promise<CollectionSummary> {
    const collection = await this.repo(
      CollectionEntity,
      this.collectionRepository,
      manager,
    ).findOne({ where: { id: collectionId, profileId } });

    if (!collection) {
      throw new NotFoundAppException(ErrorCode.COLLECTION_NOT_FOUND);
    }

    return {
      collectionId: collection.id,
      ...(await this.summarize(profileId, 'collection_id', collectionId, manager, range)),
    };
  }

  async getPlaceSummary(
    profileId: string,
    placeId: string,
    manager?: EntityManager,
    range?: SummaryRange,
  ): Promise<PlaceSummary> {
    const place = await this.repo(PlaceEntity, this.placeRepository, manager).findOne({
      where: { id: placeId, profileId },
    });

    if (!place) {
      throw new NotFoundAppException(ErrorCode.PLACE_NOT_FOUND);
    }

    return {
      placeId: place.id,
      ...(await this.summarize(profileId, 'place_id', placeId, manager, range)),
    };
  }
}
