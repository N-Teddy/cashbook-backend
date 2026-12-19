import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { IsNull, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { BadRequestAppException } from '../../../common/exceptions/app.exception';
import { AccountEntity, FundEntity } from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';
import { FundTransferDto } from '../dto/fund-transfer.dto';
import { FundsService } from './funds.service';

import { FundsTransactionsService } from './funds-transactions.service';

/** Moves a fund's balance (or part of it) to another fund (POST /funds/:id/transfer). */
@Injectable()
export class FundReallocationService {
  constructor(
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    private readonly ledgerService: LedgerService,
    private readonly fundsTransactionsService: FundsTransactionsService,
    private readonly fundsService: FundsService,
  ) {}

  /**
   * Purpose Transfer: Reallocates balance between two logical funds within the active profile.
   * This is a logical reallocation and does not alter physical bank account balances.
   */
  async transfer(
    profileId: string,
    sourceFundId: string,
    dto: FundTransferDto,
  ): Promise<{ sourceFundId: string; targetFundId: string; amount: number }> {
    if (sourceFundId === dto.targetFundId) {
      throw new BadRequestAppException(ErrorCode.FUND_TRANSFER_SAME_FUND);
    }

    const sourceFund = await this.fundsService.findOne(profileId, sourceFundId);
    const targetFund = await this.fundsService.findOne(profileId, dto.targetFundId);

    if (sourceFund.archivedAt || targetFund.archivedAt) {
      throw new BadRequestAppException(ErrorCode.FUND_TRANSFER_ARCHIVED);
    }

    // One DB transaction: if any step fails, none of the per-account moves commit.
    return this.fundRepository.manager.transaction(async (manager) => {
      const sourceBalance = await this.ledgerService.getFundBalance(
        profileId,
        sourceFundId,
        manager,
      );
      if (sourceBalance < dto.amount) {
        throw new BadRequestAppException(ErrorCode.FUND_INSUFFICIENT_BALANCE, {
          available: sourceBalance.toFixed(2),
          requested: dto.amount.toFixed(2),
        });
      }

      const accounts = await manager.find(AccountEntity, {
        where: { profileId, archivedAt: IsNull() },
        order: { isDefault: 'DESC', createdAt: 'ASC' },
      });

      // Decimal: float subtraction would leave 1e-17 crumbs and fail the final check.
      let remaining = new Decimal(dto.amount);
      for (const acc of accounts) {
        if (remaining.lte(0)) break;
        const balanceInAcc = await this.ledgerService.getFundBalanceInAccount(
          profileId,
          sourceFund.id,
          acc.id,
          manager,
        );
        if (balanceInAcc > 0) {
          const transferAmount = Math.min(balanceInAcc, remaining.toNumber());
          await this.fundsTransactionsService.transferPurpose(
            profileId,
            {
              fromFundId: sourceFund.id,
              toFundId: targetFund.id,
              fromAccountId: acc.id,
              toAccountId: acc.id,
              amount: transferAmount,
              date: dto.date,
              description:
                dto.notes || `Purpose transfer from '${sourceFund.name}' to '${targetFund.name}'`,
            },
            manager,
          );
          remaining = remaining.minus(transferAmount);
        }
      }

      if (remaining.gt(0)) {
        throw new BadRequestAppException(ErrorCode.FUND_ALLOCATION_FAILED, {
          remaining: remaining.toFixed(2),
        });
      }

      return {
        sourceFundId: sourceFund.id,
        targetFundId: targetFund.id,
        amount: dto.amount,
      };
    });
  }
}
