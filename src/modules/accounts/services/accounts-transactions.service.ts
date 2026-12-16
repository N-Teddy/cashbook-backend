import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import { applyPagination } from '../../../common/utils/pagination.util';
import { endDateExclusive } from '../../../common/utils/time.util';
import { AccountEntity, TransactionEntity } from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { QueryTransactionsDto } from '../../transactions/dto/query-transactions.dto';
import { ReconcileAccountDto, TransferFundsDto } from '../dto';

@Injectable()
export class AccountsTransactionsService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    private readonly ledgerService: LedgerService,
    private readonly currencyService: CurrencyService,
  ) {}

  /**
   * Transfers funds between two physical accounts under the same profile.
   * Concurrency-safe: acquires pessimistic write locks in deterministic order.
   */
  async transfer(profileId: string, dto: TransferFundsDto) {
    if (dto.fromAccountId === dto.toAccountId) {
      throw new BadRequestException('Source and destination accounts must be different');
    }

    return this.transactionRepository.manager.transaction(async (manager) => {
      // Deterministic lock acquisition to eliminate deadlocks
      const [firstId, secondId] = [dto.fromAccountId, dto.toAccountId].sort();
      await manager.findOne(AccountEntity, {
        where: { id: firstId, profileId },
        lock: { mode: 'pessimistic_write' },
      });
      await manager.findOne(AccountEntity, {
        where: { id: secondId, profileId },
        lock: { mode: 'pessimistic_write' },
      });

      const fromAccount = await manager.findOne(AccountEntity, {
        where: { id: dto.fromAccountId, profileId },
      });
      if (!fromAccount) {
        throw new NotFoundException(`Source Account with ID '${dto.fromAccountId}' not found`);
      }
      if (fromAccount.archivedAt) {
        throw new BadRequestException(`Source Account '${fromAccount.name}' is archived.`);
      }

      const toAccount = await manager.findOne(AccountEntity, {
        where: { id: dto.toAccountId, profileId },
      });
      if (!toAccount) {
        throw new NotFoundException(`Destination Account with ID '${dto.toAccountId}' not found`);
      }
      if (toAccount.archivedAt) {
        throw new BadRequestException(`Destination Account '${toAccount.name}' is archived.`);
      }

      if (fromAccount.currency !== toAccount.currency) {
        throw new BadRequestException(
          `Inter-account transfers require matching currencies. Source is '${fromAccount.currency}', destination is '${toAccount.currency}'.`,
        );
      }

      this.currencyService.assertValidAmount(dto.amount, fromAccount.currency);

      const currentFromBalance = await this.ledgerService.getAccountBalance(
        profileId,
        fromAccount.id,
        manager,
      );
      if (currentFromBalance < dto.amount) {
        throw new BadRequestException(
          `Insufficient funds in account '${fromAccount.name}'. Available balance: ${currentFromBalance}, required: ${dto.amount}`,
        );
      }

      const txDate = dto.date ? new Date(dto.date) : new Date();

      const outboundTx = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.TRANSFER,
        amount: dto.amount,
        currency: fromAccount.currency,
        date: txDate,
        description: dto.description || `Transfer to ${toAccount.name}`,
        accountId: fromAccount.id,
        isReversed: false,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      const inboundTx = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.INCOME,
        amount: dto.amount,
        currency: toAccount.currency,
        date: txDate,
        description: dto.description || `Transfer from ${fromAccount.name}`,
        accountId: toAccount.id,
        isReversed: false,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      const savedOutbound = await manager.save(outboundTx);
      inboundTx.linkedTransactionId = savedOutbound.id;
      const savedInbound = await manager.save(inboundTx);
      savedOutbound.linkedTransactionId = savedInbound.id;
      await manager.save(savedOutbound);

      const updatedFromBalance = await this.ledgerService.getAccountBalance(
        profileId,
        fromAccount.id,
        manager,
      );
      const updatedToBalance = await this.ledgerService.getAccountBalance(
        profileId,
        toAccount.id,
        manager,
      );

      return {
        outboundTransaction: savedOutbound,
        inboundTransaction: savedInbound,
        fromAccount: {
          id: fromAccount.id,
          name: fromAccount.name,
          newBalance: updatedFromBalance,
        },
        toAccount: {
          id: toAccount.id,
          name: toAccount.name,
          newBalance: updatedToBalance,
        },
      };
    });
  }

  /**
   * Reconciles an account balance against physical count.
   * Generates an ADJUSTMENT transaction to align system ledger with physical balance.
   */
  async reconcile(profileId: string, accountId: string, dto: ReconcileAccountDto) {
    return this.transactionRepository.manager.transaction(async (manager) => {
      const account = await manager.findOne(AccountEntity, {
        where: { id: accountId, profileId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!account) {
        throw new NotFoundException(`Account with ID '${accountId}' not found`);
      }

      if (account.archivedAt) {
        throw new BadRequestException(
          `Account '${account.name}' is archived and cannot be reconciled.`,
        );
      }

      const currentBalance = await this.ledgerService.getAccountBalance(
        profileId,
        accountId,
        manager,
      );

      if (!this.currencyService.validateAmountPrecision(dto.actualBalance, account.currency)) {
        throw new BadRequestException(
          `Balance ${dto.actualBalance} has more decimals than '${account.currency}' allows.`,
        );
      }
      const difference = new Decimal(dto.actualBalance).minus(currentBalance).toNumber();

      if (difference === 0) {
        return {
          message: 'Account balance is already aligned with actual balance',
          accountId,
          reconciledBalance: currentBalance,
        };
      }

      const txDate = dto.reconciliationDate ? new Date(dto.reconciliationDate) : new Date();
      const notesText = dto.notes ? `: ${dto.notes}` : '';
      const diffSign = difference > 0 ? '+' : '';
      const description = `Balance Reconciliation (${diffSign}${difference.toFixed(2)})${notesText}`;

      const adjustmentTx = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.ADJUSTMENT,
        amount: difference,
        currency: account.currency,
        date: txDate,
        description,
        accountId: account.id,
        isReversed: false,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      const savedTx = await manager.save(adjustmentTx);

      return {
        message: 'Account balance reconciled successfully',
        adjustmentTransaction: savedTx,
        previousBalance: currentBalance,
        reconciledBalance: dto.actualBalance,
        adjustmentAmount: difference,
      };
    });
  }

  /**
   * Retrieves paginated transaction statement for a specific account.
   */
  async getAccountStatement(profileId: string, accountId: string, query: QueryTransactionsDto) {
    const account = await this.accountRepository.findOne({
      where: { id: accountId, profileId },
    });

    if (!account) {
      throw new NotFoundException(`Account with ID '${accountId}' not found`);
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.account', 'account')
      .leftJoinAndSelect('transaction.category', 'category')
      .leftJoinAndSelect('transaction.splitSources', 'splitSources')
      .leftJoinAndSelect('splitSources.account', 'splitAccount')
      .leftJoinAndSelect('transaction.people', 'people')
      .leftJoinAndSelect('transaction.tags', 'tags')
      .where('transaction.profile_id = :profileId', { profileId })
      .andWhere('(transaction.account_id = :accountId OR splitSources.account_id = :accountId)', {
        accountId,
      });

    if (!query.includeArchived) {
      qb.andWhere('transaction.archived_at IS NULL');
    }

    if (query.type) {
      qb.andWhere('transaction.type = :type', { type: query.type });
    }

    if (query.startDate) {
      qb.andWhere('transaction.date >= :startDate', {
        startDate: new Date(query.startDate),
      });
    }

    if (query.endDate) {
      qb.andWhere('transaction.date < :endDate', {
        endDate: endDateExclusive(query.endDate),
      });
    }

    qb.orderBy('transaction.date', 'DESC').addOrderBy('transaction.createdAt', 'DESC');
    applyPagination(qb, { page, limit });

    const [data, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    const currentBalance = await this.ledgerService.getAccountBalance(profileId, accountId);

    return {
      account: {
        id: account.id,
        name: account.name,
        type: account.type,
        currency: account.currency,
        isDefault: account.isDefault,
        currentBalance,
      },
      data,
      total,
      page,
      limit,
      totalPages,
    };
  }
}
