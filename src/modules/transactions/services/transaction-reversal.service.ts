import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import {
  AccountEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';
import { ReverseTransactionDto } from '../dto';
import { TransactionQueryService } from './transaction-query.service';

/** Reverses transactions (both legs of linked pairs) without letting balances go negative. */
@Injectable()
export class TransactionReversalService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    private readonly ledgerService: LedgerService,
    private readonly transactionQueryService: TransactionQueryService,
  ) {}

  /**
   * Reverses an existing transaction.
   * Business Rules:
   * 1. Original transaction is marked as `is_reversed = true`.
   * 2. A reversing transaction is created with type `ADJUSTMENT` and reverses_transaction_id set to original ID.
   */
  async reverse(
    profileId: string,
    id: string,
    dto: ReverseTransactionDto,
  ): Promise<TransactionEntity> {
    return this.transactionRepository.manager.transaction(async (manager) => {
      const original = await manager.findOne(TransactionEntity, {
        where: { id, profileId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!original) {
        throw new NotFoundAppException(ErrorCode.TRANSACTION_NOT_FOUND);
      }

      if (original.isReversed) {
        throw new BadRequestAppException(ErrorCode.TRANSACTION_ALREADY_REVERSED);
      }

      if (original.reversesTransactionId) {
        throw new BadRequestAppException(ErrorCode.TRANSACTION_CANNOT_REVERSE_REVERSAL);
      }

      // A transfer is two records; reversing only one leg would create or destroy money.
      const linked = original.linkedTransactionId
        ? await manager.findOne(TransactionEntity, {
            where: { id: original.linkedTransactionId, profileId, isReversed: false },
            lock: { mode: 'pessimistic_write' },
          })
        : null;
      const legs = linked ? [original, linked] : [original];

      // Lock every touched account, then refuse if the reversal would overdraw one of them.
      const splitAccounts = await manager.find(TransactionSplitSourceEntity, {
        where: { transactionId: In(legs.map((t) => t.id)) },
      });
      const accountIds = [
        ...new Set([...legs.map((t) => t.accountId), ...splitAccounts.map((s) => s.accountId)]),
      ].sort();
      const fundIds = [...new Set(legs.map((t) => t.fundId).filter((f): f is string => !!f))];
      for (const accountId of accountIds) {
        await manager.findOne(AccountEntity, {
          where: { id: accountId, profileId },
          lock: { mode: 'pessimistic_write' },
        });
      }
      const before = await this.balancesOf(profileId, accountIds, fundIds, manager);

      const reversalDate = dto.reversalDate ? new Date(dto.reversalDate) : new Date();
      const savedReversal = await this.writeReversal(manager, original, reversalDate, dto.reason);
      if (linked) {
        await this.writeReversal(manager, linked, reversalDate, dto.reason);
      }

      const after = await this.balancesOf(profileId, accountIds, fundIds, manager);
      for (const [key, value] of after) {
        if (value < 0 && value < (before.get(key) ?? 0)) {
          throw new BadRequestAppException(
            ErrorCode.TRANSACTION_REVERSAL_INSUFFICIENT_BALANCE,
            undefined,
            { balance: key.split(':')[0], wouldBe: String(value) },
          );
        }
      }

      return this.transactionQueryService.findOne(profileId, savedReversal.id, manager);
    });
  }

  /** Balances keyed `account:<id>` / `fund:<id>`, read inside the given transaction. */
  private async balancesOf(
    profileId: string,
    accountIds: string[],
    fundIds: string[],
    manager: EntityManager,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    for (const id of accountIds) {
      result.set(
        `account:${id}`,
        await this.ledgerService.getAccountBalance(profileId, id, manager),
      );
    }
    for (const id of fundIds) {
      result.set(`fund:${id}`, await this.ledgerService.getFundBalance(profileId, id, manager));
    }
    return result;
  }

  private async writeReversal(
    manager: EntityManager,
    original: TransactionEntity,
    date: Date,
    reason?: string,
  ): Promise<TransactionEntity> {
    original.isReversed = true;
    await manager.save(TransactionEntity, original);

    const reasonText = reason ? `: ${reason}` : '';
    return manager.save(
      manager.create(TransactionEntity, {
        profileId: original.profileId,
        type: TransactionType.ADJUSTMENT,
        amount: original.amount,
        currency: original.currency,
        date,
        description: `Reversal of transaction ${original.id}${reasonText}`,
        accountId: original.accountId,
        fundId: original.fundId ?? null,
        collectionId: original.collectionId ?? null,
        placeId: original.placeId ?? null,
        categorySlug: original.categorySlug ?? null,
        reversesTransactionId: original.id,
        isReversed: false,
        syncStatus: DEFAULT_SYNC_STATUS,
      }),
    );
  }
}
