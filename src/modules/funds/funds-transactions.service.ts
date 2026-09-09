import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import {
  AccountEntity,
  CategoryEntity,
  FundEntity,
  PersonEntity,
  TransactionEntity,
} from '../../database/entities';
import { LedgerService } from '../ledger/ledger.service';
import { CurrencyService } from '../reference/currency.service';
import { DepositFundDto, TransferFundBalanceDto, WithdrawFundDto } from './dto';

@Injectable()
export class FundsTransactionsService {
  constructor(
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    private readonly ledgerService: LedgerService,
    private readonly dataSource: DataSource,
    private readonly currencyService: CurrencyService,
  ) {}

  /**
   * Transfer balance between two logical funds (UC-703).
   * Supports both Intra-Account transfers (fromAccountId === toAccountId) and Inter-Account transfers.
   */
  async transferPurpose(
    profileId: string,
    dto: TransferFundBalanceDto,
  ): Promise<{ outflowTransaction: TransactionEntity; inflowTransaction: TransactionEntity }> {
    if (dto.fromFundId === dto.toFundId) {
      throw new BadRequestException('Source and destination funds must be different');
    }

    const txDate = dto.date ? new Date(dto.date) : new Date();

    return await this.dataSource.transaction(async (manager) => {
      // Deterministic lock acquisition to eliminate deadlocks
      const [firstAccId, secondAccId] = [dto.fromAccountId, dto.toAccountId].sort();
      await manager.findOne(AccountEntity, {
        where: { id: firstAccId, profileId },
        lock: { mode: 'pessimistic_write' },
      });
      if (firstAccId !== secondAccId) {
        await manager.findOne(AccountEntity, {
          where: { id: secondAccId, profileId },
          lock: { mode: 'pessimistic_write' },
        });
      }

      const fromFund = await manager.findOne(FundEntity, {
        where: { id: dto.fromFundId, profileId, archivedAt: IsNull() },
      });
      if (!fromFund) {
        throw new NotFoundException(`Source fund '${dto.fromFundId}' not found or is archived`);
      }

      const toFund = await manager.findOne(FundEntity, {
        where: { id: dto.toFundId, profileId, archivedAt: IsNull() },
      });
      if (!toFund) {
        throw new NotFoundException(`Destination fund '${dto.toFundId}' not found or is archived`);
      }

      const fromAccount = await manager.findOne(AccountEntity, {
        where: { id: dto.fromAccountId, profileId, archivedAt: IsNull() },
      });
      if (!fromAccount) {
        throw new NotFoundException(
          `Source account '${dto.fromAccountId}' not found or is archived`,
        );
      }

      const toAccount = await manager.findOne(AccountEntity, {
        where: { id: dto.toAccountId, profileId, archivedAt: IsNull() },
      });
      if (!toAccount) {
        throw new NotFoundException(
          `Destination account '${dto.toAccountId}' not found or is archived`,
        );
      }

      this.currencyService.assertValidAmount(dto.amount, fromAccount.currency);
      dto.amount = this.currencyService.round(dto.amount, fromAccount.currency);

      // Verify fund balance in source account inside transaction
      const fundBalanceInSourceAccount = await this.ledgerService.getFundBalanceInAccount(
        profileId,
        fromFund.id,
        fromAccount.id,
        manager,
      );
      if (fundBalanceInSourceAccount < dto.amount) {
        throw new BadRequestException(
          `Insufficient fund balance in source account. Fund '${fromFund.name}' has ${fundBalanceInSourceAccount} ${fromAccount.currency} in account '${fromAccount.name}', but requested ${dto.amount}`,
        );
      }

      // If inter-account transfer, check physical source account balance
      if (fromAccount.id !== toAccount.id) {
        const sourceAccountBalance = await this.ledgerService.getAccountBalance(
          profileId,
          fromAccount.id,
          manager,
        );
        if (sourceAccountBalance < dto.amount) {
          throw new BadRequestException(
            `Insufficient physical balance in source account '${fromAccount.name}' (${sourceAccountBalance} ${fromAccount.currency})`,
          );
        }

        if (fromAccount.currency !== toAccount.currency) {
          throw new BadRequestException(
            `Currency mismatch between source account (${fromAccount.currency}) and destination account (${toAccount.currency})`,
          );
        }
      }

      // 1. Outflow from source fund & account
      const outflow = manager.create(TransactionEntity, {
        profileId,
        accountId: fromAccount.id,
        fundId: fromFund.id,
        type: TransactionType.TRANSFER,
        amount: dto.amount,
        currency: fromAccount.currency,
        date: txDate,
        description:
          dto.description || `Purpose transfer from fund '${fromFund.name}' to '${toFund.name}'`,
        syncStatus: 'synced',
      });
      const savedOutflow = await manager.save(outflow);

      // 2. Inflow into destination fund & account
      const inflow = manager.create(TransactionEntity, {
        profileId,
        accountId: toAccount.id,
        fundId: toFund.id,
        type: TransactionType.CONTRIBUTION,
        amount: dto.amount,
        currency: toAccount.currency,
        date: txDate,
        description:
          dto.description || `Purpose transfer from fund '${fromFund.name}' to '${toFund.name}'`,
        syncStatus: 'synced',
      });
      const savedInflow = await manager.save(inflow);

      return { outflowTransaction: savedOutflow, inflowTransaction: savedInflow };
    });
  }

  /**
   * Deposit money into a fund via a physical account (UC-702 Inflow).
   * Optionally attaches a person/contact and a category.
   */
  async deposit(
    profileId: string,
    fundId: string,
    dto: DepositFundDto,
  ): Promise<TransactionEntity> {
    const fund = await this.fundRepository.findOne({
      where: { id: fundId, profileId, archivedAt: IsNull() },
    });
    if (!fund) {
      throw new NotFoundException(`Fund with ID '${fundId}' not found or is archived`);
    }

    const account = await this.accountRepository.findOne({
      where: { id: dto.accountId, profileId, archivedAt: IsNull() },
    });
    if (!account) {
      throw new NotFoundException(`Account with ID '${dto.accountId}' not found or is archived`);
    }

    let person: PersonEntity | undefined;
    if (dto.personId) {
      const foundPerson = await this.personRepository.findOne({
        where: { id: dto.personId, profileId },
      });
      if (!foundPerson) {
        throw new NotFoundException(`Person with ID '${dto.personId}' not found`);
      }
      person = foundPerson;
    }

    let category: CategoryEntity | undefined;
    if (dto.categorySlug) {
      const foundCategory = await this.categoryRepository.findOne({
        where: [
          { slug: dto.categorySlug, profileId },
          { slug: dto.categorySlug, profileId: IsNull() },
        ],
      });
      if (!foundCategory) {
        throw new NotFoundException(`Category with slug '${dto.categorySlug}' not found`);
      }
      category = foundCategory;
    }

    this.currencyService.assertValidAmount(dto.amount, account.currency);
    const validAmount = this.currencyService.round(dto.amount, account.currency);

    const transaction = this.transactionRepository.create({
      profileId,
      accountId: account.id,
      fundId: fund.id,
      type: TransactionType.CONTRIBUTION,
      amount: validAmount,
      currency: account.currency,
      categorySlug: category?.slug,
      date: dto.date ? new Date(dto.date) : new Date(),
      description: dto.description || `Deposit to fund '${fund.name}'`,
      people: person ? [person] : undefined,
      syncStatus: 'synced',
    });

    return await this.transactionRepository.save(transaction);
  }

  /**
   * Withdraw / Spend money from a fund via a physical account (UC-702 Outflow).
   * Validates both physical account balance and fund balance in account.
   */
  async withdraw(
    profileId: string,
    fundId: string,
    dto: WithdrawFundDto,
  ): Promise<TransactionEntity> {
    return await this.dataSource.transaction(async (manager) => {
      const fund = await manager.findOne(FundEntity, {
        where: { id: fundId, profileId, archivedAt: IsNull() },
      });
      if (!fund) {
        throw new NotFoundException(`Fund with ID '${fundId}' not found or is archived`);
      }

      const account = await manager.findOne(AccountEntity, {
        where: { id: dto.accountId, profileId, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) {
        throw new NotFoundException(`Account with ID '${dto.accountId}' not found or is archived`);
      }

      this.currencyService.assertValidAmount(dto.amount, account.currency);
      dto.amount = this.currencyService.round(dto.amount, account.currency);

      // 1. Verify physical account balance inside transaction
      const currentAccountBalance = await this.ledgerService.getAccountBalance(
        profileId,
        account.id,
        manager,
      );
      if (currentAccountBalance < dto.amount) {
        throw new BadRequestException(
          `Insufficient account balance (${currentAccountBalance} ${account.currency}) in account '${account.name}'`,
        );
      }

      // 2. Verify fund balance in this account inside transaction
      const fundBalanceInAccount = await this.ledgerService.getFundBalanceInAccount(
        profileId,
        fund.id,
        account.id,
        manager,
      );
      if (fundBalanceInAccount < dto.amount) {
        throw new BadRequestException(
          `Insufficient fund balance in account '${account.name}'. Fund '${fund.name}' has ${fundBalanceInAccount} ${account.currency} in this account, but requested ${dto.amount}`,
        );
      }

      let person: PersonEntity | undefined;
      if (dto.personId) {
        const foundPerson = await manager.findOne(PersonEntity, {
          where: { id: dto.personId, profileId },
        });
        if (!foundPerson) {
          throw new NotFoundException(`Person with ID '${dto.personId}' not found`);
        }
        person = foundPerson;
      }

      let category: CategoryEntity | undefined;
      if (dto.categorySlug) {
        const foundCategory = await manager.findOne(CategoryEntity, {
          where: [
            { slug: dto.categorySlug, profileId },
            { slug: dto.categorySlug, profileId: IsNull() },
          ],
        });
        if (!foundCategory) {
          throw new NotFoundException(`Category with slug '${dto.categorySlug}' not found`);
        }
        category = foundCategory;
      }

      const transaction = manager.create(TransactionEntity, {
        profileId,
        accountId: account.id,
        fundId: fund.id,
        type: TransactionType.EXPENSE,
        amount: dto.amount,
        currency: account.currency,
        categorySlug: category?.slug,
        date: dto.date ? new Date(dto.date) : new Date(),
        description: dto.description || `Expense from fund '${fund.name}'`,
        people: person ? [person] : undefined,
        syncStatus: 'synced',
      });

      return await manager.save(TransactionEntity, transaction);
    });
  }

  /**
   * Retrieves detailed fund statement including total metrics, physical account allocation breakdown,
   * and paginated transaction history (UC-707).
   */
  async getFundStatement(
    profileId: string,
    fundId: string,
    query: { page?: number; limit?: number } = {},
  ) {
    const fund = await this.fundRepository.findOne({
      where: { id: fundId, profileId, archivedAt: IsNull() },
    });
    if (!fund) {
      throw new NotFoundException(`Fund with ID '${fundId}' not found`);
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 20));
    const totalBalance = await this.ledgerService.getFundBalance(profileId, fund.id);

    // Compute physical account allocation breakdown for this fund
    const transactions = await this.transactionRepository.find({
      where: {
        profileId,
        fundId: fund.id,
        isReversed: false,
        archivedAt: IsNull(),
      },
      relations: { account: true },
    });

    const accountMap = new Map<
      string,
      { accountId: string; accountName: string; currency: string; balanceInFund: number }
    >();

    for (const tx of transactions) {
      const accId = tx.accountId;
      const accName = tx.account?.name || 'Unknown Account';
      const curr = tx.currency || 'USD';
      const amt = Number(tx.amount) || 0;

      let entry = accountMap.get(accId);
      if (!entry) {
        entry = {
          accountId: accId,
          accountName: accName,
          currency: curr,
          balanceInFund: 0,
        };
        accountMap.set(accId, entry);
      }
      if (
        tx.type === TransactionType.CONTRIBUTION ||
        tx.type === TransactionType.INCOME ||
        (tx.type === TransactionType.ADJUSTMENT && amt > 0)
      ) {
        entry.balanceInFund += amt;
      } else if (
        tx.type === TransactionType.EXPENSE ||
        tx.type === TransactionType.TRANSFER ||
        (tx.type === TransactionType.ADJUSTMENT && amt < 0)
      ) {
        entry.balanceInFund -= amt;
      }
    }

    const accountBreakdown = Array.from(accountMap.values());

    const [paginatedTxs, total] = await this.transactionRepository.findAndCount({
      where: {
        profileId,
        fundId: fund.id,
        archivedAt: IsNull(),
      },
      relations: { account: true, people: true },
      order: { date: 'DESC', createdAt: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    });

    return {
      fund: {
        id: fund.id,
        name: fund.name,
        type: fund.type,
        targetAmount: fund.targetAmount,
        targetDate: fund.targetDate,
        notes: fund.notes,
        icon: fund.icon,
        color: fund.color,
      },
      metrics: {
        totalBalance,
        accountBreakdown,
      },
      transactions: {
        data: paginatedTxs,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
