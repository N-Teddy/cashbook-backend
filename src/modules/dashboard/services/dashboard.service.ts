import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import { AccountEntity, FundEntity, TransactionEntity } from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    private readonly ledgerService: LedgerService,
  ) {}

  /**
   * Derives dynamic dashboard financial summary metrics from immutable transactions via the Ledger engine.
   * Leverages batched queries to prevent N+1 overhead and accurately computes net worth.
   */
  async getSummary(profileId: string) {
    const [accounts, funds, recentTransactions, accountBalances, fundBalances, debtSummary] =
      await Promise.all([
        this.accountRepository.find({
          where: { profileId, archivedAt: IsNull() },
          order: { isDefault: 'DESC', name: 'ASC' },
        }),
        this.fundRepository.find({
          where: { profileId, archivedAt: IsNull() },
          order: { name: 'ASC' },
        }),
        this.transactionRepository.find({
          where: { profileId, archivedAt: IsNull(), isReversed: false },
          relations: { account: true, fund: true, category: true, place: true },
          order: { date: 'DESC', createdAt: 'DESC' },
          take: 5,
        }),
        this.ledgerService.getAccountBalances(profileId),
        this.ledgerService.getFundBalances(profileId),
        this.ledgerService.getAllPeopleDebtSummary(profileId),
      ]);

    // 1. Account balances via batched Ledger Engine
    const accountsWithBalances = accounts.map((acc) => ({
      ...acc,
      currentBalance: accountBalances.get(acc.id) ?? 0,
    }));

    // 2. Fund balances via batched Ledger Engine
    const fundsWithBalances = funds.map((fund) => ({
      ...fund,
      currentBalance: fundBalances.get(fund.id) ?? 0,
    }));

    // 3. Outstanding Debts via batched Ledger Engine
    const { totalOwedToMe, totalIOwe, netDebt } = debtSummary;

    // 4. Monthly Flow Metrics
    const now = new Date();
    // shortcut: month boundaries are UTC; use the profile's time zone once profiles store one.
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const startOfNextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

    const monthlyTransactions = await this.transactionRepository
      .createQueryBuilder('t')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.archived_at IS NULL')
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.linked_transaction_id IS NULL') // transfer legs are not income/expense
      .andWhere('t.date >= :startOfMonth AND t.date < :startOfNextMonth', {
        startOfMonth,
        startOfNextMonth,
      })
      .getMany();

    let totalIncomeThisMonth = 0;
    let totalExpenseThisMonth = 0;

    monthlyTransactions.forEach((tx) => {
      const amount = Number(tx.amount) || 0;
      if (tx.type === TransactionType.INCOME) {
        totalIncomeThisMonth += amount;
      } else if (tx.type === TransactionType.EXPENSE) {
        totalExpenseThisMonth += amount;
      }
    });

    const cashAvailable = accountsWithBalances.reduce((sum, acc) => sum + acc.currentBalance, 0);
    const managedMoney = fundsWithBalances.reduce((sum, f) => sum + f.currentBalance, 0);
    // Net worth = physical cash available + money owed to the user - money the user owes.
    // Fund balances are logical subdivisions of account cash, so they must not be added again.
    const netWorth = cashAvailable + totalOwedToMe - totalIOwe;

    return {
      cashAvailable,
      netWorth,
      managedMoney,
      monthlySummary: {
        income: totalIncomeThisMonth,
        expense: totalExpenseThisMonth,
        net: totalIncomeThisMonth - totalExpenseThisMonth,
      },
      outstandingDebts: {
        totalIOwe,
        totalOwedToMe,
        netDebt,
      },
      accounts: accountsWithBalances,
      funds: fundsWithBalances,
      recentTransactions,
    };
  }
}
