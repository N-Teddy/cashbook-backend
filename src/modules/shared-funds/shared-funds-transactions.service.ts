import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../common/constants/sync-status.constants';
import { SharedFundStatus } from '../../common/enums/shared-fund-status.enum';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { CurrencyService } from '../reference/currency.service';
import { CreateContributionDto, RecordWithdrawalDto } from './dto';
import { SharedFundsService } from './shared-funds.service';

@Injectable()
export class SharedFundsTransactionsService {
  constructor(
    @InjectRepository(SharedFundContributionEntity)
    private readonly contributionRepository: Repository<SharedFundContributionEntity>,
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
      throw new BadRequestException(
        `Cannot add contribution to a shared fund in '${sharedFund.status}' status.`,
      );
    }

    if (!dto.contributorProfileId && !dto.tempContributorName) {
      throw new BadRequestException(
        'Contribution must provide either a registered contributor profile ID or a temporary contributor name.',
      );
    }

    this.currencyService.assertValidCurrency(dto.currency);
    this.currencyService.assertValidAmount(dto.amount, dto.currency);
    const validContributionAmount = this.currencyService.round(dto.amount, dto.currency);

    const contribution = this.contributionRepository.create({
      sharedFundId: sharedFund.id,
      contributorProfileId: dto.contributorProfileId ?? null,
      tempContributorName: dto.tempContributorName ?? null,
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
  ): Promise<{ message: string; sharedFundId: string; amount: number }> {
    const sharedFund = await this.sharedFundsService.findOne(creatorProfileId, sharedFundId);

    if (sharedFund.status !== SharedFundStatus.OPEN) {
      throw new BadRequestException(
        `Cannot record withdrawal from a shared fund in '${sharedFund.status}' status.`,
      );
    }

    this.currencyService.assertValidCurrency(dto.currency);
    this.currencyService.assertValidAmount(dto.amount, dto.currency);
    const validWithdrawalAmount = this.currencyService.round(dto.amount, dto.currency);

    const availableBalance = (sharedFund.contributions || []).reduce(
      (sum, c) => sum + Number(c.amount),
      0,
    );
    if (availableBalance < validWithdrawalAmount) {
      throw new BadRequestException(
        `Insufficient balance in shared fund. Available: ${availableBalance.toFixed(2)}, Requested: ${validWithdrawalAmount.toFixed(2)}`,
      );
    }

    const withdrawal = this.contributionRepository.create({
      sharedFundId: sharedFund.id,
      amount: -Math.abs(validWithdrawalAmount),
      currency: dto.currency,
      note: dto.note ? `[WITHDRAWAL] ${dto.note}` : '[WITHDRAWAL]',
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    await this.contributionRepository.save(withdrawal);

    return {
      message: 'Withdrawal recorded successfully',
      sharedFundId: sharedFund.id,
      amount: dto.amount,
    };
  }
}
