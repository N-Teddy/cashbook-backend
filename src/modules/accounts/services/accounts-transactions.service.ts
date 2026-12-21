import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { SuccessCode } from '../../../common/constants/success-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { operationResult } from '../../../common/interfaces/operation-result';
import { AccountEntity, TransactionEntity } from '../../../database/entities';
import { saveLinkedPair } from '../../ledger/linked-pair.util';
import { BalanceGuardService } from '../../ledger/services/balance-guard.service';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { QueryTransactionsDto } from '../../transactions/dto/query-transactions.dto';
import { TransactionQueryService } from '../../transactions/services/transaction-query.service';
import { TransactionRefsService } from '../../transactions/services/transaction-refs.service';
import { ReconcileAccountDto, TransferFundsDto } from '../dto';

/** Description of the expense a transfer fee creates; clients translate it by this exact text. */
export const TRANSFER_FEE_DESCRIPTION = 'Transfer fee';

@Injectable()
export class AccountsTransactionsService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    private readonly ledgerService: LedgerService,
    private readonly currencyService: CurrencyService,
    private readonly balanceGuard: BalanceGuardService,
    private readonly transactionQueryService: TransactionQueryService,
    private readonly refs: TransactionRefsService,
  ) {}

  /**
   * Transfers funds between two physical accounts under the same profile.
   * Concurrency-safe: acquires pessimistic write locks in deterministic order.
   */
  async transfer(profileId: string, dto: TransferFundsDto) {
    if (dto.fromAccountId === dto.toAccountId) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_TRANSFER_SAME_ACCOUNT);
    }
    const tags = await this.refs.tags(profileId, dto.tagSlugs ?? []);
    if (dto.placeId) await this.refs.place(profileId, dto.placeId);
    if (dto.collectionId) await this.refs.openCollection(profileId, dto.collectionId);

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
        throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
      }
      if (fromAccount.archivedAt) {
        throw new BadRequestAppException(ErrorCode.ACCOUNT_ARCHIVED, { name: fromAccount.name });
      }

      const toAccount = await manager.findOne(AccountEntity, {
        where: { id: dto.toAccountId, profileId },
      });
      if (!toAccount) {
        throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
      }
      if (toAccount.archivedAt) {
        throw new BadRequestAppException(ErrorCode.ACCOUNT_ARCHIVED, { name: toAccount.name });
      }

      if (fromAccount.currency !== toAccount.currency) {
        throw new BadRequestAppException(ErrorCode.ACCOUNT_TRANSFER_CURRENCY_MISMATCH, {
          from: fromAccount.currency,
          to: toAccount.currency,
        });
      }

      this.currencyService.assertValidAmount(dto.amount, fromAccount.currency);
      const fee = dto.fee ?? 0;
      if (fee > 0) this.currencyService.assertValidAmount(fee, fromAccount.currency);

      // The fee leaves the source account too, so the overdraft check covers both.
      await this.balanceGuard.assertSpendable(
        manager,
        profileId,
        fromAccount,
        new Decimal(dto.amount).plus(fee).toNumber(),
      );

      const txDate = dto.date ? new Date(dto.date) : new Date();

      const [savedOutbound, savedInbound] = await saveLinkedPair(
        manager,
        {
          profileId,
          type: TransactionType.TRANSFER,
          amount: dto.amount,
          currency: fromAccount.currency,
          date: txDate,
          description: dto.description || `Transfer to ${toAccount.name}`,
          accountId: fromAccount.id,
          isReversed: false,
          // On this leg only, so that a transfer counts once under its tags, place and collection.
          tags,
          placeId: dto.placeId ?? null,
          collectionId: dto.collectionId ?? null,
        },
        {
          profileId,
          type: TransactionType.INCOME,
          amount: dto.amount,
          currency: toAccount.currency,
          date: txDate,
          description: dto.description || `Transfer from ${fromAccount.name}`,
          accountId: toAccount.id,
          isReversed: false,
        },
      );

      // A separate expense, not a leg of the pair: reversing the transfer leaves the fee paid.
      const feeTransaction =
        fee > 0
          ? await manager.save(
              manager.create(TransactionEntity, {
                profileId,
                type: TransactionType.EXPENSE,
                amount: fee,
                currency: fromAccount.currency,
                date: txDate,
                description: TRANSFER_FEE_DESCRIPTION,
                accountId: fromAccount.id,
                isReversed: false,
                syncStatus: DEFAULT_SYNC_STATUS,
              }),
            )
          : null;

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
        feeTransaction,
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
        throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
      }

      if (account.archivedAt) {
        throw new BadRequestAppException(ErrorCode.ACCOUNT_ARCHIVED, { name: account.name });
      }

      const currentBalance = await this.ledgerService.getAccountBalance(
        profileId,
        accountId,
        manager,
      );

      if (!this.currencyService.validateAmountPrecision(dto.actualBalance, account.currency)) {
        throw new BadRequestAppException(ErrorCode.ACCOUNT_AMOUNT_TOO_PRECISE, {
          amount: dto.actualBalance,
          currency: account.currency,
        });
      }
      const difference = new Decimal(dto.actualBalance).minus(currentBalance).toNumber();

      if (difference === 0) {
        return operationResult(
          { accountId, reconciledBalance: currentBalance },
          SuccessCode.ACCOUNT_ALREADY_RECONCILED,
        );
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

      return operationResult(
        {
          adjustmentTransaction: savedTx,
          previousBalance: currentBalance,
          reconciledBalance: dto.actualBalance,
          adjustmentAmount: difference,
        },
        SuccessCode.ACCOUNT_RECONCILED,
      );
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
      throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
    }

    // Same list, filters and relations as GET /transactions, pinned to this account.
    const page = await this.transactionQueryService.findAll(profileId, { ...query, accountId });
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
      ...page,
    };
  }
}
