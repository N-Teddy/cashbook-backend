import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import { endDateExclusive } from '../../../common/utils/time.util';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { QueryReportsDto } from '../dto/query-reports.dto';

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
      .andWhere('tx.archived_at IS NULL')
      .andWhere('tx.is_reversed = false')
      .andWhere('tx.reverses_transaction_id IS NULL')
      // Transfer legs move money between own accounts; they are neither income nor expense.
      .andWhere('tx.linked_transaction_id IS NULL');

    if (query.startDate && query.endDate && new Date(query.startDate) > new Date(query.endDate)) {
      throw new BadRequestException('startDate must be on or before endDate.');
    }

    if (query.startDate) {
      qb.andWhere('tx.date >= :startDate', { startDate: new Date(query.startDate) });
    }

    if (query.endDate) {
      qb.andWhere('tx.date < :endDate', { endDate: endDateExclusive(query.endDate) });
    }

    const transactions = await qb.getMany();

    let totalIncome = 0;
    let totalExpense = 0;

    const categoryMap = new Map<string, { name: string; amount: number; count: number }>();
    const accountMap = new Map<string, { name: string; income: number; expense: number }>();
    const placeMap = new Map<string, { name: string; amount: number; count: number }>();
    const tagMap = new Map<string, { slug: string; amount: number; count: number }>();

    transactions.forEach((tx) => {
      const amount = Number(tx.amount) || 0;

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
      }

      // Account breakdown
      if (tx.account) {
        const accKey = tx.account.id;
        const current = accountMap.get(accKey) || {
          name: tx.account.name,
          income: 0,
          expense: 0,
        };
        if (tx.type === TransactionType.INCOME) {
          current.income += amount;
        } else if (tx.type === TransactionType.EXPENSE) {
          current.expense += amount;
        }
        accountMap.set(accKey, current);
      }

      // Place breakdown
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
    }));

    const places = Array.from(placeMap.entries()).map(([id, val]) => ({
      placeId: id,
      name: val.name,
      totalSpent: val.amount,
      count: val.count,
    }));

    const tags = Array.from(tagMap.values());

    return {
      period: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,
      },
      cashFlow: {
        totalIncome,
        totalExpense,
        netSavings,
        savingsRate: Number(savingsRate.toFixed(2)),
      },
      categories,
      accounts,
      places,
      tags,
    };
  }
}
