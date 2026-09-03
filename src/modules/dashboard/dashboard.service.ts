import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import {
  AccountEntity,
  FundEntity,
  PersonEntity,
  TransactionEntity,
} from '../../database/entities';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(PersonEntity) readonly _personRepository: Repository<PersonEntity>,
  ) {}

  /**
   * Derives dynamic dashboard financial summary metrics from immutable transactions.
   */
  async getSummary(profileId: string) {
    const accounts = await this.accountRepository.find({
      where: { profileId, archivedAt: IsNull() },
      order: { isDefault: 'DESC', name: 'ASC' },
    });

    const funds = await this.fundRepository.find({
      where: { profileId, archivedAt: IsNull() },
      order: { name: 'ASC' },
    });

    const transactions = await this.transactionRepository.find({
      where: { profileId, archivedAt: IsNull() },
      relations: { account: true, fund: true, category: true, place: true },
      order: { date: 'DESC', createdAt: 'DESC' },
    });

    // 1. Account balances
    const accountBalances = new Map<string, number>();
    accounts.forEach((acc) => {
      accountBalances.set(acc.id, 0);
    });

    // 2. Fund balances
    const fundBalances = new Map<string, number>();
    funds.forEach((fund) => {
      fundBalances.set(fund.id, 0);
    });

    let totalIncomeThisMonth = 0;
    let totalExpenseThisMonth = 0;

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    let totalOwedToMe = 0; // Receivables
    let totalIOwe = 0; // Payables

    transactions.forEach((tx) => {
      const amount = Number(tx.amount) || 0;
      const txDate = new Date(tx.date);

      // Account Balance Impact
      if (tx.accountId && accountBalances.has(tx.accountId)) {
        const current = accountBalances.get(tx.accountId) || 0;
        if (tx.type === TransactionType.INCOME || tx.type === TransactionType.ADJUSTMENT) {
          accountBalances.set(tx.accountId, current + amount);
        } else if (tx.type === TransactionType.EXPENSE) {
          accountBalances.set(tx.accountId, current - amount);
        } else if (tx.type === TransactionType.TRANSFER) {
          accountBalances.set(tx.accountId, current - amount);
        }
      }

      // Fund Balance Impact
      if (tx.fundId && fundBalances.has(tx.fundId)) {
        const current = fundBalances.get(tx.fundId) || 0;
        if (tx.type === TransactionType.CONTRIBUTION || tx.type === TransactionType.INCOME) {
          fundBalances.set(tx.fundId, current + amount);
        } else if (tx.type === TransactionType.EXPENSE) {
          fundBalances.set(tx.fundId, current - amount);
        }
      }

      // Monthly Flow
      if (txDate >= startOfMonth && txDate <= endOfMonth) {
        if (tx.type === TransactionType.INCOME) {
          totalIncomeThisMonth += amount;
        } else if (tx.type === TransactionType.EXPENSE) {
          totalExpenseThisMonth += amount;
        }
      }

      // Debt tracking
      if (tx.type === TransactionType.DEBT) {
        if (amount > 0) {
          totalOwedToMe += amount;
        } else {
          totalIOwe += Math.abs(amount);
        }
      }
    });

    const accountsWithBalances = accounts.map((acc) => ({
      ...acc,
      currentBalance: accountBalances.get(acc.id) || 0,
    }));

    const fundsWithBalances = funds.map((f) => ({
      ...f,
      currentBalance: fundBalances.get(f.id) || 0,
    }));

    const cashAvailable = accountsWithBalances.reduce((sum, acc) => sum + acc.currentBalance, 0);
    const managedMoney = fundsWithBalances.reduce((sum, f) => sum + f.currentBalance, 0);
    const netWorth = cashAvailable + managedMoney - totalIOwe;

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
        netDebt: totalOwedToMe - totalIOwe,
      },
      accounts: accountsWithBalances,
      funds: fundsWithBalances,
      recentTransactions: transactions.slice(0, 5),
    };
  }
}
