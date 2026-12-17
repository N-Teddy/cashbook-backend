import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { AccountEntity } from '../../../database/entities';
import { LedgerService } from './ledger.service';

/**
 * The one place that locks an account for a money movement and refuses overdrafts.
 * Both methods must run inside the caller's DB transaction (pass its manager).
 */
@Injectable()
export class BalanceGuardService {
  constructor(private readonly ledgerService: LedgerService) {}

  /** Locks the account row until the transaction ends; 404 if not in the profile, 400 if archived. */
  async lockActiveAccount(
    manager: EntityManager,
    profileId: string,
    accountId: string,
  ): Promise<AccountEntity> {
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
    return account;
  }

  /** Refuses when `amount` would overdraw the (already locked) account; returns its balance. */
  async assertSpendable(
    manager: EntityManager,
    profileId: string,
    account: Pick<AccountEntity, 'id' | 'name'>,
    amount: number,
  ): Promise<number> {
    const balance = await this.ledgerService.getAccountBalance(profileId, account.id, manager);
    if (balance < amount) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_INSUFFICIENT_FUNDS, {
        name: account.name,
        available: balance,
        required: amount,
      });
    }
    return balance;
  }
}
