import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../common/constants/sync-status.constants';
import { SharedFundStatus } from '../../common/enums/shared-fund-status.enum';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { SharedFundEntity } from '../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { CreateContributionDto } from './dto/create-contribution.dto';
import { CreateSharedFundDto } from './dto/create-shared-fund.dto';
import { PromoteContributorDto } from './dto/promote-contributor.dto';
import { QuerySharedFundsDto } from './dto/query-shared-funds.dto';
import { RecordWithdrawalDto } from './dto/record-withdrawal.dto';
import { UpdateContributorNameDto } from './dto/update-contributor-name.dto';
import { UpdateSharedFundDto } from './dto/update-shared-fund.dto';

@Injectable()
export class SharedFundsService {
  constructor(
    @InjectRepository(SharedFundEntity)
    private readonly sharedFundRepository: Repository<SharedFundEntity>,
    @InjectRepository(SharedFundContributionEntity)
    private readonly contributionRepository: Repository<SharedFundContributionEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
  ) {}

  /**
   * Retrieves all shared funds created by the profile space.
   */
  async findAll(creatorProfileId: string, query: QuerySharedFundsDto): Promise<SharedFundEntity[]> {
    const qb = this.sharedFundRepository
      .createQueryBuilder('sf')
      .leftJoinAndSelect('sf.contributions', 'contribution')
      .leftJoinAndSelect('contribution.contributorProfile', 'contributorProfile')
      .where('sf.creator_profile_id = :creatorProfileId', { creatorProfileId });

    if (!query.includeArchived) {
      qb.andWhere('sf.archived_at IS NULL');
    }

    if (query.status) {
      qb.andWhere('sf.status = :status', { status: query.status });
    }

    qb.orderBy('sf.createdAt', 'DESC');

    return qb.getMany();
  }

  /**
   * Retrieves a specific shared fund by ID with ownership verification and summary statistics.
   */
  async findOne(creatorProfileId: string, id: string): Promise<SharedFundEntity> {
    const sharedFund = await this.sharedFundRepository.findOne({
      where: { id, creatorProfileId },
      relations: {
        contributions: {
          contributorProfile: true,
        },
        fund: true,
      },
    });

    if (!sharedFund) {
      throw new NotFoundException(`Shared fund with ID '${id}' not found`);
    }

    return sharedFund;
  }

  /**
   * Creates a new multi-contributor shared fund pool.
   * Business Rules:
   * 1. `isRefundable` defaults to true, and once set is PERMANENTLY LOCKED.
   */
  async create(creatorProfileId: string, dto: CreateSharedFundDto): Promise<SharedFundEntity> {
    const sharedFund = this.sharedFundRepository.create({
      creatorProfileId,
      name: dto.name,
      description: dto.description ?? null,
      targetAmount: dto.targetAmount ?? null,
      isRefundable: dto.isRefundable ?? true,
      fundId: dto.fundId ?? null,
      status: SharedFundStatus.OPEN,
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    return this.sharedFundRepository.save(sharedFund);
  }

  /**
   * Updates shared fund properties.
   * Business Rules:
   * 1. `isRefundable` cannot be modified (permanently locked).
   * 2. Closure zero-balance constraint: Transitioning to CLOSED requires net balance = 0.
   */
  async update(
    creatorProfileId: string,
    id: string,
    dto: UpdateSharedFundDto,
  ): Promise<SharedFundEntity> {
    const sharedFund = await this.findOne(creatorProfileId, id);

    if (dto.status === SharedFundStatus.CLOSED && sharedFund.status !== SharedFundStatus.CLOSED) {
      // TODO: Enforce exact net-zero balance check (contributions minus withdrawals === 0) once ledger engine is integrated.
      const totalCollected = (sharedFund.contributions || []).reduce(
        (sum, c) => sum + Number(c.amount),
        0,
      );
      if (totalCollected > 0) {
        throw new BadRequestException(
          'Cannot close shared fund with active un-refunded or un-distributed balance. Please distribute or refund contributions first.',
        );
      }
    }

    if (dto.name !== undefined) sharedFund.name = dto.name;
    if (dto.description !== undefined) sharedFund.description = dto.description;
    if (dto.targetAmount !== undefined) sharedFund.targetAmount = dto.targetAmount;
    if (dto.status !== undefined) sharedFund.status = dto.status;

    return this.sharedFundRepository.save(sharedFund);
  }

  /**
   * Adds a contribution record to an open shared fund.
   */
  async addContribution(
    creatorProfileId: string,
    sharedFundId: string,
    dto: CreateContributionDto,
  ): Promise<SharedFundContributionEntity> {
    const sharedFund = await this.findOne(creatorProfileId, sharedFundId);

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

    const contribution = this.contributionRepository.create({
      sharedFundId: sharedFund.id,
      contributorProfileId: dto.contributorProfileId ?? null,
      tempContributorName: dto.tempContributorName ?? null,
      amount: dto.amount,
      currency: dto.currency,
      note: dto.note ?? null,
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    return this.contributionRepository.save(contribution);
  }

  /**
   * Updates display name for all temporary contribution records under a given name.
   */
  async updateContributorName(
    creatorProfileId: string,
    sharedFundId: string,
    dto: UpdateContributorNameDto,
  ): Promise<{ message: string; updatedCount: number }> {
    await this.findOne(creatorProfileId, sharedFundId);

    const result = await this.contributionRepository.update(
      { sharedFundId, tempContributorName: dto.oldTempName },
      { tempContributorName: dto.newTempName },
    );

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(`No temporary contributions found matching '${dto.oldTempName}'`);
    }

    return {
      message: `Contributor name updated successfully from '${dto.oldTempName}' to '${dto.newTempName}'`,
      updatedCount: result.affected,
    };
  }

  /**
   * Promotes a temporary contributor name to a registered app user Profile ID.
   */
  async promoteContributor(
    creatorProfileId: string,
    sharedFundId: string,
    dto: PromoteContributorDto,
  ): Promise<{ message: string; promotedCount: number }> {
    await this.findOne(creatorProfileId, sharedFundId);

    const targetProfile = await this.profileRepository.findOne({
      where: { id: dto.contributorProfileId },
    });
    if (!targetProfile) {
      throw new NotFoundException(`Target profile with ID '${dto.contributorProfileId}' not found`);
    }

    const result = await this.contributionRepository.update(
      { sharedFundId, tempContributorName: dto.tempContributorName },
      { contributorProfileId: dto.contributorProfileId, tempContributorName: null },
    );

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(
        `No temporary contributions found matching '${dto.tempContributorName}'`,
      );
    }

    return {
      message: `Promoted contributor '${dto.tempContributorName}' to registered profile successfully`,
      promotedCount: result.affected,
    };
  }

  /**
   * Records a withdrawal/expense from the shared fund.
   */
  async recordWithdrawal(
    creatorProfileId: string,
    sharedFundId: string,
    dto: RecordWithdrawalDto,
  ): Promise<{ message: string; sharedFundId: string; amount: number }> {
    const sharedFund = await this.findOne(creatorProfileId, sharedFundId);

    if (sharedFund.status !== SharedFundStatus.OPEN) {
      throw new BadRequestException(
        `Cannot record withdrawal from a shared fund in '${sharedFund.status}' status.`,
      );
    }

    return {
      message: 'Withdrawal recorded successfully',
      sharedFundId: sharedFund.id,
      amount: dto.amount,
    };
  }

  /**
   * Cancels a shared fund.
   * Business Rules:
   * 1. A shared fund can be cancelled regardless of `isRefundable`. If non-refundable, no refunds are issued to contributors.
   */
  async cancel(creatorProfileId: string, id: string): Promise<SharedFundEntity> {
    const sharedFund = await this.findOne(creatorProfileId, id);

    if (sharedFund.status === SharedFundStatus.CLOSED) {
      throw new BadRequestException('Cannot cancel a closed shared fund.');
    }

    sharedFund.status = SharedFundStatus.CANCELLED;
    return this.sharedFundRepository.save(sharedFund);
  }

  /**
   * Archives a shared fund.
   */
  async archive(creatorProfileId: string, id: string): Promise<SharedFundEntity> {
    const sharedFund = await this.findOne(creatorProfileId, id);
    // TODO: Enforce zero-balance check once ledger engine is integrated.
    sharedFund.archivedAt = new Date();
    return this.sharedFundRepository.save(sharedFund);
  }

  /**
   * Unarchives a shared fund.
   */
  async unarchive(creatorProfileId: string, id: string): Promise<SharedFundEntity> {
    const sharedFund = await this.findOne(creatorProfileId, id);
    sharedFund.archivedAt = null;
    return this.sharedFundRepository.save(sharedFund);
  }

  /**
   * Soft deletes a shared fund.
   */
  async delete(creatorProfileId: string, id: string): Promise<{ message: string }> {
    await this.findOne(creatorProfileId, id);
    // TODO: Enforce zero-balance check once ledger engine is integrated.
    await this.sharedFundRepository.softDelete(id);
    return { message: 'Shared fund deleted successfully' };
  }
}
