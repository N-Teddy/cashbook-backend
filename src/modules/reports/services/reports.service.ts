import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import { BadRequestAppException } from '../../../common/exceptions/app.exception';
import { endDateExclusive } from '../../../common/utils/time.util';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { cashFlowScope } from '../../ledger/cash-flow-scope';
import { QueryReportsDto } from '../dto/query-reports.dto';

const biggestExpense = (tx: TransactionEntity | null) =>
  tx && {
    id: tx.id,
    description: tx.description ?? null,
    category: tx.category?.name ?? null,
    amount: Number(tx.amount),
  };

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
  ) {}

  /**
   * Generates multi-dimensional financial reports for the specified date range.
   */
  async getSummaryReport(profileId: string, query: QueryReportsDto) {
    const qb = this.transactionRepository
      .createQueryBuilder('tx')
      .leftJoinAndSelect('tx.category', 'category')
      .leftJoinAndSelect('tx.account', 'account')
      .leftJoinAndSelect('tx.place', 'place')
      .leftJoinAndSelect('tx.tags', 'tags')
      .where('tx.profile_id = :profileId', { profileId })
      .andWhere(cashFlowScope('tx'))
      // A gift or a loan alone must not make a month look used while its totals are zero.
      .andWhere('tx.type IN (:...types)', {
        types: [TransactionType.INCOME, TransactionType.EXPENSE],
      });

    if (query.startDate && query.endDate && new Date(query.startDate) > new Date(query.endDate)) {
      throw new BadRequestAppException(ErrorCode.REPORT_START_AFTER_END);
    }

    if (query.startDate) {
      qb.andWhere('tx.date >= :startDate', { startDate: new Date(query.startDate) });
    }

    if (query.endDate) {
      qb.andWhere('tx.date < :endDate', { endDate: endDateExclusive(query.endDate) });
    }

    if (query.fundId) {
      qb.andWhere('tx.fund_id = :fundId', { fundId: query.fundId });
    }

    const transactions = await qb.getMany();

    let totalIncome = 0;
    let totalExpense = 0;
    const uncategorized = { totalAmount: 0, count: 0 };
    let biggest: TransactionEntity | null = null;
    const dayMap = new Map<string, number>();

    const categoryMap = new Map<string, { name: string; amount: number; count: number }>();
    const accountMap = new Map<
      string,
      { name: string; income: number; expense: number; count: number; expenseCount: number }
    >();
    const placeMap = new Map<string, { name: string; amount: number; count: number }>();
    const tagMap = new Map<string, { slug: string; amount: number; count: number }>();

    transactions.forEach((tx) => {
      const amount = Number(tx.amount) || 0;
      // shortcut: UTC days, like the period's bounds; use the profile's time zone once it has one.
      const day = new Date(tx.date).toISOString().slice(0, 10);
      dayMap.set(day, (dayMap.get(day) ?? 0) + 1);
      if (tx.type === TransactionType.EXPENSE && amount > Number(biggest?.amount ?? 0))
        biggest = tx;

      if (tx.type === TransactionType.INCOME) {
        totalIncome += amount;
      } else if (tx.type === TransactionType.EXPENSE) {
        totalExpense += amount;
      }

      // Category breakdown (for expenses)
      if (tx.type === TransactionType.EXPENSE && tx.category) {
        const catKey = tx.category.slug;
        const current = categoryMap.get(catKey) || {
          name: tx.category.name,
          amount: 0,
          count: 0,
        };
        categoryMap.set(catKey, {
          name: tx.category.name,
          amount: current.amount + amount,
          count: current.count + 1,
        });
      } else if (tx.type === TransactionType.EXPENSE) {
        uncategorized.totalAmount += amount;
        uncategorized.count += 1;
      }

      // Account breakdown
      if (tx.account) {
        const accKey = tx.account.id;
        const current = accountMap.get(accKey) || {
          name: tx.account.name,
          income: 0,
          expense: 0,
          count: 0,
          expenseCount: 0,
        };
        current.count += 1;
        if (tx.type === TransactionType.INCOME) {
          current.income += amount;
        } else if (tx.type === TransactionType.EXPENSE) {
          current.expense += amount;
          current.expenseCount += 1;
        }
        accountMap.set(accKey, current);
      }

      // Places and tags say where money was spent, so income does not count there.
      if (tx.type !== TransactionType.EXPENSE) return;

      if (tx.place) {
        const placeKey = tx.place.id;
        const current = placeMap.get(placeKey) || {
          name: tx.place.name,
          amount: 0,
          count: 0,
        };
        placeMap.set(placeKey, {
          name: tx.place.name,
          amount: current.amount + amount,
          count: current.count + 1,
        });
      }

      // Tags breakdown
      if (tx.tags && tx.tags.length > 0) {
        tx.tags.forEach((tag) => {
          const current = tagMap.get(tag.slug) || { slug: tag.slug, amount: 0, count: 0 };
          tagMap.set(tag.slug, {
            slug: tag.slug,
            amount: current.amount + amount,
            count: current.count + 1,
          });
        });
      }
    });

    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

    const categories = Array.from(categoryMap.entries()).map(([slug, val]) => ({
      slug,
      name: val.name,
      totalAmount: val.amount,
      percentage: totalExpense > 0 ? (val.amount / totalExpense) * 100 : 0,
      count: val.count,
    }));

    const accounts = Array.from(accountMap.entries()).map(([id, val]) => ({
      accountId: id,
      name: val.name,
      income: val.income,
      expense: val.expense,
      net: val.income - val.expense,
      count: val.count,
      expenseCount: val.expenseCount,
    }));

    const places = Array.from(placeMap.entries()).map(([id, val]) => ({
      placeId: id,
      name: val.name,
      totalSpent: val.amount,
      count: val.count,
    }));

    const tags = Array.from(tagMap.values());
    const [busiest] = [...dayMap].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]));

    return {
      period: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,
      },
      count: transactions.length,
      cashFlow: {
        totalIncome,
        totalExpense,
        netSavings,
        savingsRate: Number(savingsRate.toFixed(2)),
      },
      categories,
      uncategorized,
      accounts,
      places,
      tags,
      biggestExpense: biggestExpense(biggest),
      busiestDay: busiest ? { date: busiest[0], count: busiest[1] } : null,
    };
  }
}
