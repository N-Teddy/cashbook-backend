import { Repository } from 'typeorm';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { ReportsService } from './reports.service';

jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined }));

const account = { id: 'a', name: 'Cash' };
const place = { id: 'p', name: 'Market' };
const tags = [{ slug: 'home' }];
const rows = [
  {
    type: TransactionType.INCOME,
    amount: '100',
    date: '2026-12-01T09:00:00Z',
    account,
    place,
    tags,
  },
  {
    id: 'big',
    type: TransactionType.EXPENSE,
    amount: '30',
    date: '2026-12-03T09:00:00Z',
    account,
    place,
    tags,
    category: { slug: 'food', name: 'Food' },
  },
  { type: TransactionType.EXPENSE, amount: '10', date: '2026-12-03T18:00:00Z', account, tags: [] },
];

describe('ReportsService', () => {
  const where: string[] = [];
  const qb = {
    leftJoinAndSelect: () => qb,
    where: () => qb,
    andWhere: (sql: string) => {
      where.push(sql);
      return qb;
    },
    getMany: async () => rows,
  };
  const service = new ReportsService({
    createQueryBuilder: () => qb,
  } as unknown as Repository<TransactionEntity>);

  it('counts spending by category, account, place and tag without the income', async () => {
    const r = await service.getSummaryReport('profile', { fundId: 'f' });
    expect(where).toContain('tx.fund_id = :fundId');
    expect(r.count).toBe(3);
    expect(r.cashFlow).toMatchObject({ totalIncome: 100, totalExpense: 40, netSavings: 60 });
    expect(r.categories).toEqual([
      { slug: 'food', name: 'Food', totalAmount: 30, percentage: 75, count: 1 },
    ]);
    expect(r.uncategorized).toEqual({ totalAmount: 10, count: 1 });
    expect(r.accounts[0]).toMatchObject({ income: 100, expense: 40, count: 3, expenseCount: 2 });
    expect(r.places).toEqual([{ placeId: 'p', name: 'Market', totalSpent: 30, count: 1 }]);
    expect(r.tags).toEqual([{ slug: 'home', amount: 30, count: 1 }]);
    expect(r.biggestExpense).toEqual({
      id: 'big',
      description: null,
      category: 'Food',
      amount: 30,
    });
    expect(r.busiestDay).toEqual({ date: '2026-12-03', count: 2 });
  });
});
