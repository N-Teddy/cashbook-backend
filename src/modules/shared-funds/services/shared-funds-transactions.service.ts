import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { SharedFundEntryType } from '../../../common/enums/shared-fund-entry-type.enum';
import { SharedFundStatus } from '../../../common/enums/shared-fund-status.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { AccountEntity } from '../../../database/entities/account.entity';
import { PersonEntity } from '../../../database/entities/person.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { SharedFundEntity } from '../../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../../database/entities/shared-fund-contribution.entity';
import { CurrencyService } from '../../reference/services/currency.service';
import { CreateContributionDto, RecordWithdrawalDto, RefundContributionDto } from '../dto';
import { SharedFundsService } from './shared-funds.service';

@Injectable()
export class SharedFundsTransactionsService {
  constructor(
    @InjectRepository(SharedFundContributionEntity)
    private readonly contributionRepository: Repository<SharedFundContributionEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    private readonly sharedFundsService: SharedFundsService,
    private readonly currencyService: CurrencyService,
  ) {}

  /**
   * Adds a contribution record to an open shared fund.
   */
  async addContribution(
    creatorProfileId: string,
    sharedFundId: string,
    dto: CreateContributionDto,
  ): Promise<SharedFundContributionEntity> {
    const sharedFund = await this.sharedFundsService.findOne(creatorProfileId, sharedFundId);

    if (sharedFund.status !== SharedFundStatus.OPEN) {
      throw new BadRequestAppException(ErrorCode.SHARED_FUND_NOT_ACCEPTING_CONTRIBUTIONS, {
        status: sharedFund.status,
      });
    }

    let personId: string | null = null;
    let contributorProfileId: string | null = null;

    if (dto.personId) {
      const person = await this.personRepository.findOne({
        where: { id: dto.personId, profileId: creatorProfileId },
      });
      if (!person) {
        throw new NotFoundAppException(ErrorCode.PERSON_NOT_FOUND);
      }
      personId = person.id;
    } else if (dto.contributorProfileId) {
      // Check if contributorProfileId is actually a personId from the people contacts table
      const person = await this.personRepository.findOne({
        where: { id: dto.contributorProfileId, profileId: creatorProfileId },
      });
      if (person) {
        personId = person.id;
      } else {
        const exists = await this.personRepository.manager.exists(ProfileEntity, {
          where: { id: dto.contributorProfileId },
        });
        if (!exists) {
          throw new NotFoundAppException(ErrorCode.SHARED_FUND_CONTRIBUTOR_NOT_FOUND);
        }
        contributorProfileId = dto.contributorProfileId;
      }
    }

    if (!personId && !contributorProfileId && !dto.tempContributorName) {
      throw new BadRequestAppException(ErrorCode.SHARED_FUND_CONTRIBUTOR_REQUIRED);
    }

    if (dto.accountId) {
      const account = await this.accountRepository.findOne({
        where: { id: dto.accountId, profileId: creatorProfileId },
      });
      if (!account) {
        throw new NotFoundAppException(ErrorCode.SHARED_FUND_ACCOUNT_NOT_FOUND);
      }
    }

    await this.assertCreatorCurrency(creatorProfileId, dto.currency);
    this.currencyService.assertValidAmount(dto.amount, dto.currency);
    const validContributionAmount = this.currencyService.round(dto.amount, dto.currency);

    const contribution = this.contributionRepository.create({
      sharedFundId: sharedFund.id,
      personId,
      contributorProfileId,
      tempContributorName: dto.tempContributorName ?? null,
      accountId: dto.accountId ?? null,
      type: SharedFundEntryType.CONTRIBUTION,
      amount: validContributionAmount,
      currency: dto.currency,
      note: dto.note ?? null,
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    return this.contributionRepository.save(contribution);
  }

  /**
   * Records a withdrawal/expense from the shared fund.
   */
  async recordWithdrawal(
    creatorProfileId: string,
    sharedFundId: string,
    dto: RecordWithdrawalDto,
  ): Promise<{ sharedFundId: string; amount: number }> {
    return this.contributionRepository.manager.transaction(async (manager) => {
      const sharedFund = await this.lockAndLoad(manager, creatorProfileId, sharedFundId);

      if (sharedFund.status !== SharedFundStatus.OPEN) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_NOT_ACCEPTING_WITHDRAWALS, {
          status: sharedFund.status,
        });
      }

      if (sharedFund.allowWithdrawals === false) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_WITHDRAWALS_NOT_ALLOWED);
      }

      if (dto.accountId) {
        const account = await this.accountRepository.findOne({
          where: { id: dto.accountId, profileId: creatorProfileId },
        });
        if (!account) {
          throw new NotFoundAppException(ErrorCode.SHARED_FUND_ACCOUNT_NOT_FOUND);
        }
      }

      await this.assertCreatorCurrency(creatorProfileId, dto.currency, manager);
      this.currencyService.assertValidAmount(dto.amount, dto.currency);
      const validWithdrawalAmount = this.currencyService.round(dto.amount, dto.currency);

      const availableBalance = sharedFund.currentBalance ?? 0;
      if (availableBalance < validWithdrawalAmount) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_INSUFFICIENT_BALANCE, {
          available: availableBalance.toFixed(2),
          requested: validWithdrawalAmount.toFixed(2),
        });
      }

      const withdrawal = manager.create(SharedFundContributionEntity, {
        sharedFundId: sharedFund.id,
        accountId: dto.accountId ?? null,
        type: SharedFundEntryType.WITHDRAWAL,
        amount: validWithdrawalAmount,
        currency: dto.currency,
        note: dto.note ? `[WITHDRAWAL] ${dto.note}` : '[WITHDRAWAL]',
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      await manager.save(withdrawal);

      return {
        sharedFundId: sharedFund.id,
        amount: validWithdrawalAmount,
      };
    });
  }

  /**
   * Balances are summed without converting, so every entry must use the creator profile's currency.
   */
  private async assertCreatorCurrency(
    creatorProfileId: string,
    currency: string,
    manager: EntityManager = this.contributionRepository.manager,
  ): Promise<void> {
    const profile = await manager.findOneOrFail(ProfileEntity, {
      where: { id: creatorProfileId },
      select: { id: true, currency: true },
    });
    if (currency !== profile.currency) {
      throw new BadRequestAppException(ErrorCode.SHARED_FUND_CURRENCY_MISMATCH, {
        expected: profile.currency,
        actual: currency,
      });
    }
  }

  /**
   * Locks the shared fund row, then loads it with fresh balances, so a balance check
   * and the write that follows can't interleave with another withdrawal or refund.
   */
  private async lockAndLoad(manager: EntityManager, creatorProfileId: string, id: string) {
    // Lock without relations: Postgres refuses FOR UPDATE on the nullable side of outer joins.
    await manager.findOne(SharedFundEntity, {
      where: { id, creatorProfileId },
      lock: { mode: 'pessimistic_write' },
    });
    return this.sharedFundsService.findOne(creatorProfileId, id, manager);
  }

  /**
   * Issues an individual refund for a specific contribution (UC-410).
   */
  async refundContribution(
    creatorProfileId: string,
    sharedFundId: string,
    contributionId: string,
    dto: RefundContributionDto,
  ): Promise<SharedFundContributionEntity> {
    return this.contributionRepository.manager.transaction(async (manager) => {
      const sharedFund = await this.lockAndLoad(manager, creatorProfileId, sharedFundId);

      if (sharedFund.status !== SharedFundStatus.OPEN) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_NOT_ACCEPTING_REFUNDS, {
          status: sharedFund.status,
        });
      }

      if (!sharedFund.isRefundable) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_NON_REFUNDABLE);
      }

      const contribution = await manager.findOne(SharedFundContributionEntity, {
        where: { id: contributionId, sharedFundId: sharedFund.id },
      });
      if (!contribution) {
        throw new NotFoundAppException(ErrorCode.SHARED_FUND_CONTRIBUTION_NOT_FOUND);
      }

      if (contribution.type !== SharedFundEntryType.CONTRIBUTION) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_REFUND_NOT_CONTRIBUTION);
      }

      const existingRefund = await manager.findOne(SharedFundContributionEntity, {
        where: { refundedContributionId: contribution.id },
      });
      if (existingRefund) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_ALREADY_REFUNDED);
      }

      if (dto.accountId) {
        const account = await this.accountRepository.findOne({
          where: { id: dto.accountId, profileId: creatorProfileId },
        });
        if (!account) {
          throw new NotFoundAppException(ErrorCode.SHARED_FUND_ACCOUNT_NOT_FOUND);
        }
      }

      const availableBalance = sharedFund.currentBalance ?? 0;
      const refundAmount = Number(contribution.amount);
      if (availableBalance < refundAmount) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_INSUFFICIENT_BALANCE_FOR_REFUND, {
          available: availableBalance.toFixed(2),
          refund: refundAmount.toFixed(2),
        });
      }

      const refund = manager.create(SharedFundContributionEntity, {
        sharedFundId: sharedFund.id,
        personId: contribution.personId,
        contributorProfileId: contribution.contributorProfileId,
        tempContributorName: contribution.tempContributorName,
        accountId: dto.accountId ?? null,
        type: SharedFundEntryType.REFUND,
        refundedContributionId: contribution.id,
        amount: refundAmount,
        currency: contribution.currency,
        note: dto.note
          ? `[REFUND] ${dto.note}`
          : `[REFUND] Refund for contribution #${contribution.id.slice(0, 8)}`,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      return manager.save(refund);
    });
  }
}
