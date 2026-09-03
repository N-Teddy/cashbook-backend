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
import { LedgerService } from '../ledger/ledger.service';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    private readonly ledgerService: LedgerService,
  ) {}

  /**
   * Derives dynamic dashboard financial summary metrics from immutable transactions via the Ledger engine.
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

    const people = await this.personRepository.find({
      where: { profileId, archivedAt: IsNull() },
    });

    const recentTransactions = await this.transactionRepository.find({
      where: { profileId, archivedAt: IsNull(), isReversed: false },
      relations: { account: true, fund: true, category: true, place: true },
      order: { date: 'DESC', createdAt: 'DESC' },
      take: 5,
    });

    // 1. Account balances via Ledger Engine
    const accountsWithBalances = await Promise.all(
      accounts.map(async (acc) => {
        const balance = await this.ledgerService.getAccountBalance(profileId, acc.id);
        return {
          ...acc,
          currentBalance: balance,
        };
      }),
    );

    // 2. Fund balances via Ledger Engine
    const fundsWithBalances = await Promise.all(
      funds.map(async (fund) => {
        const balance = await this.ledgerService.getFundBalance(profileId, fund.id);
        return {
          ...fund,
          currentBalance: balance,
        };
      }),
    );

    // 3. Outstanding Debts via Ledger Engine (Gift Neutral & Write-Off Aware)
    let totalOwedToMe = 0; // Receivables (contacts owe user)
    let totalIOwe = 0; // Payables (user owes contacts)

    await Promise.all(
      people.map(async (person) => {
        const debtSummary = await this.ledgerService.getPersonDebtSummary(profileId, person.id);
        if (debtSummary.netBalance > 0) {
          totalOwedToMe += debtSummary.netBalance;
        } else if (debtSummary.netBalance < 0) {
          totalIOwe += Math.abs(debtSummary.netBalance);
        }
      }),
    );

    // 4. Monthly Flow Metrics
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const monthlyTransactions = await this.transactionRepository
      .createQueryBuilder('t')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.archived_at IS NULL')
      .andWhere('t.is_reversed = false')
      .andWhere('t.date >= :startOfMonth AND t.date <= :endOfMonth', {
        startOfMonth: startOfMonth.toISOString().substring(0, 10),
        endOfMonth: endOfMonth.toISOString().substring(0, 10),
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
      recentTransactions,
    };
  }
}
