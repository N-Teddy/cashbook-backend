import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import {
  CollectionEntity,
  PersonEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../database/entities';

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
  ) {}

  /**
   * Derives the dynamic net balance of a physical account from immutable transaction history.
   * Incorporates primary inflows, primary outflows, and secondary split source funding.
   * Strictly ignores reversed or archived transactions.
   */
  async getAccountBalance(profileId: string, accountId: string): Promise<number> {
    // 1. Inflows to account (Primary account on non-reversed INCOME or positive ADJUSTMENT)
    const inflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('(t.type = :incomeType OR (t.type = :adjType AND t.amount > 0))', {
        incomeType: TransactionType.INCOME,
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const inflows = parseFloat(inflowsResult?.sum || '0');

    // 2. Primary Outflows (where no split sources exist)
    const primaryOutflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .leftJoin('t.splitSources', 'ss')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('ss.id IS NULL') // No split sources
      .andWhere('(t.type IN (:...outflowTypes) OR (t.type = :adjType AND t.amount < 0))', {
        outflowTypes: [
          TransactionType.EXPENSE,
          TransactionType.TRANSFER,
          TransactionType.DEBT,
          TransactionType.GIFT,
          TransactionType.CONTRIBUTION,
        ],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const primaryOutflows = parseFloat(primaryOutflowsResult?.sum || '0');

    // 3. Split Outflows (where this account was a funding split source)
    const splitOutflowsResult = await this.splitSourceRepository
      .createQueryBuilder('ss')
      .innerJoin('ss.transaction', 't')
      .select('COALESCE(SUM(ss.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('ss.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .getRawOne();

    const splitOutflows = parseFloat(splitOutflowsResult?.sum || '0');

    return inflows - primaryOutflows - splitOutflows;
  }

  /**
   * Derives the dynamic net balance of a logical fund bucket.
   * Incorporates contributions, incomes, fund transfers, and adjustments.
   */
  async getFundBalance(profileId: string, fundId: string): Promise<number> {
    const fundInflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('(t.type IN (:...inflowTypes) OR (t.type = :adjType AND t.amount > 0))', {
        inflowTypes: [TransactionType.CONTRIBUTION, TransactionType.INCOME],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundInflows = parseFloat(fundInflowsResult?.sum || '0');

    const fundOutflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('(t.type IN (:...outflowTypes) OR (t.type = :adjType AND t.amount < 0))', {
        outflowTypes: [TransactionType.EXPENSE, TransactionType.TRANSFER],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundOutflows = parseFloat(fundOutflowsResult?.sum || '0');

    return fundInflows - fundOutflows;
  }

  /**
   * Derives the dynamic net balance of a logical fund bucket within a specific physical account.
   */
  async getFundBalanceInAccount(
    profileId: string,
    fundId: string,
    accountId: string,
  ): Promise<number> {
    const fundInflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('(t.type IN (:...inflowTypes) OR (t.type = :adjType AND t.amount > 0))', {
        inflowTypes: [TransactionType.CONTRIBUTION, TransactionType.INCOME],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundInflows = parseFloat(fundInflowsResult?.sum || '0');

    const fundOutflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.fund_id = :fundId', { fundId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('(t.type IN (:...outflowTypes) OR (t.type = :adjType AND t.amount < 0))', {
        outflowTypes: [TransactionType.EXPENSE, TransactionType.TRANSFER],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const fundOutflows = parseFloat(fundOutflowsResult?.sum || '0');

    return fundInflows - fundOutflows;
  }

  /**
   * Dynamically aggregates person debt summary for a contact.
   * Enforces:
   * - Gift Neutrality Rule: Transactions typed as GIFT are excluded from debt calculations.
   * - Write-Off Rule: WRITE_OFF transactions explicitly forgive outstanding debt.
   */
  async getPersonDebtSummary(profileId: string, personId: string): Promise<PersonDebtSummary> {
    const person = await this.personRepository.findOne({
      where: { id: personId, profileId },
    });

    if (!person) {
      throw new NotFoundException(`Person with ID '${personId}' not found`);
    }

    const transactions = await this.transactionRepository
      .createQueryBuilder('t')
      .innerJoin('t.people', 'p')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('p.id = :personId', { personId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .getMany();

    let totalLent = 0;
    let totalBorrowed = 0;
    let totalRepaid = 0;
    let totalWrittenOff = 0;

    for (const tx of transactions) {
      const amount = Number(tx.amount) || 0;

      // GIFT neutrality: ignore completely for net debt balance
      if (tx.type === TransactionType.GIFT) {
        continue;
      }

      if (tx.type === TransactionType.DEBT) {
        if (amount > 0) {
          totalLent += amount;
        } else {
          totalBorrowed += Math.abs(amount);
        }
      } else if (tx.type === TransactionType.TRANSFER || tx.type === TransactionType.ADJUSTMENT) {
        if (amount > 0) {
          totalRepaid += amount;
        } else {
          totalRepaid -= Math.abs(amount);
        }
      } else if (tx.type === TransactionType.WRITE_OFF) {
        totalWrittenOff += amount;
      }
    }

    const netBalance = totalLent - totalBorrowed - totalRepaid - totalWrittenOff;

    return {
      personId: person.id,
      name: person.name,
      totalLent,
      totalBorrowed,
      totalRepaid,
      totalWrittenOff,
      netBalance,
    };
  }

  /**
   * Dynamically aggregates financial metrics for a Collection.
   */
  async getCollectionSummary(profileId: string, collectionId: string): Promise<CollectionSummary> {
    const collection = await this.collectionRepository.findOne({
      where: { id: collectionId, profileId },
    });

    if (!collection) {
      throw new NotFoundException(`Collection with ID '${collectionId}' not found`);
    }

    const transactions = await this.transactionRepository.find({
      where: { profileId, collectionId, isReversed: false, archivedAt: IsNull() },
    });

    let totalIncome = 0;
    let totalExpense = 0;

    for (const tx of transactions) {
      const amount = Number(tx.amount) || 0;
      if (tx.type === TransactionType.INCOME) {
        totalIncome += amount;
      } else if (tx.type === TransactionType.EXPENSE) {
        totalExpense += amount;
      }
    }

    return {
      collectionId: collection.id,
      totalIncome,
      totalExpense,
      netAmount: totalIncome - totalExpense,
      transactionCount: transactions.length,
    };
  }
}
