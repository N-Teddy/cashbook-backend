import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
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
  /**
   * Purpose Transfer: Reallocates balance between two logical funds within the active profile.
   * This is a logical reallocation and does not alter physical bank account balances.
   */
  async transfer(
    profileId: string,
    sourceFundId: string,
    dto: FundTransferDto,
  ): Promise<{ message: string; sourceFundId: string; targetFundId: string; amount: number }> {
    if (sourceFundId === dto.targetFundId) {
      throw new BadRequestException('Source fund and target fund must be different.');
    }

    const sourceFund = await this.fundsService.findOne(profileId, sourceFundId);
    const targetFund = await this.fundsService.findOne(profileId, dto.targetFundId);

    if (sourceFund.archivedAt || targetFund.archivedAt) {
      throw new BadRequestException('Cannot transfer funds involving archived logical funds.');
    }

    // One DB transaction: if any step fails, none of the per-account moves commit.
    return this.fundRepository.manager.transaction(async (manager) => {
      const sourceBalance = await this.ledgerService.getFundBalance(
        profileId,
        sourceFundId,
        manager,
      );
      if (sourceBalance < dto.amount) {
        throw new BadRequestException(
          `Insufficient fund balance for transfer. Available: ${sourceBalance.toFixed(2)}, Requested: ${dto.amount.toFixed(2)}`,
        );
      }

      const accounts = await manager.find(AccountEntity, {
        where: { profileId, archivedAt: IsNull() },
        order: { isDefault: 'DESC', createdAt: 'ASC' },
      });

      let remaining = dto.amount;
      for (const acc of accounts) {
        if (remaining <= 0) break;
        const balanceInAcc = await this.ledgerService.getFundBalanceInAccount(
          profileId,
          sourceFund.id,
          acc.id,
          manager,
        );
        if (balanceInAcc > 0) {
          const transferAmount = Math.min(balanceInAcc, remaining);
          await this.fundsTransactionsService.transferPurpose(
            profileId,
            {
              fromFundId: sourceFund.id,
              toFundId: targetFund.id,
              fromAccountId: acc.id,
              toAccountId: acc.id,
              amount: transferAmount,
              description:
                dto.notes || `Purpose transfer from '${sourceFund.name}' to '${targetFund.name}'`,
            },
            manager,
          );
          remaining -= transferAmount;
        }
      }

      if (remaining > 0.001) {
        throw new BadRequestException(
          `Unable to allocate purpose transfer across accounts. Remaining unallocated: ${remaining.toFixed(2)}`,
        );
      }

      return {
        message: 'Purpose transfer completed successfully',
        sourceFundId: sourceFund.id,
        targetFundId: targetFund.id,
        amount: dto.amount,
      };
    });
  }
}
