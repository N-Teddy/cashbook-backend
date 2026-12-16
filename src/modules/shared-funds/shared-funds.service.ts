import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../common/constants/sync-status.constants';
import { SharedFundEntryType } from '../../common/enums/shared-fund-entry-type.enum';
import { SharedFundStatus } from '../../common/enums/shared-fund-status.enum';
import { AccountEntity } from '../../database/entities/account.entity';
import { FundEntity } from '../../database/entities/fund.entity';
import { PersonEntity } from '../../database/entities/person.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { SharedFundEntity } from '../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { CreateSharedFundDto } from './dto/create-shared-fund.dto';
import { PromoteContributorDto } from './dto/promote-contributor.dto';
import { QuerySharedFundsDto } from './dto/query-shared-funds.dto';
import { UpdateContributorNameDto } from './dto/update-contributor-name.dto';
import { UpdateSharedFundDto } from './dto/update-shared-fund.dto';

/** Closed and cancelled are final; cancel() has its own rules. */
const ALLOWED_STATUS_CHANGES: Record<SharedFundStatus, SharedFundStatus[]> = {
  [SharedFundStatus.DRAFT]: [SharedFundStatus.OPEN, SharedFundStatus.CANCELLED],
  [SharedFundStatus.OPEN]: [SharedFundStatus.CLOSED, SharedFundStatus.CANCELLED],
  [SharedFundStatus.CLOSED]: [],
  [SharedFundStatus.CANCELLED]: [],
};

@Injectable()
export class SharedFundsService {
  constructor(
    @InjectRepository(SharedFundEntity)
    private readonly sharedFundRepository: Repository<SharedFundEntity>,
    @InjectRepository(SharedFundContributionEntity)
    private readonly contributionRepository: Repository<SharedFundContributionEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
  ) {}

  /**
   * Helper to dynamically compute balance metrics for a shared fund.
   */
  private calculateStats(sharedFund: SharedFundEntity): SharedFundEntity {
    const entries = sharedFund.contributions || [];
    let totalCollected = 0;
    let totalWithdrawn = 0;
    let totalRefunded = 0;
    const uniqueContributors = new Set<string>();

    for (const item of entries) {
      const amt = Math.abs(Number(item.amount) || 0);
      if (item.type === SharedFundEntryType.WITHDRAWAL || Number(item.amount) < 0) {
        totalWithdrawn += amt;
      } else if (item.type === SharedFundEntryType.REFUND) {
        totalRefunded += amt;
      } else {
        totalCollected += amt;
        if (item.personId) {
          uniqueContributors.add(`c:${item.personId}`);
        } else if (item.contributorProfileId) {
          uniqueContributors.add(`p:${item.contributorProfileId}`);
        } else if (item.tempContributorName) {
          uniqueContributors.add(`t:${item.tempContributorName.trim().toLowerCase()}`);
        }
      }
    }

    sharedFund.totalCollected = totalCollected;
    sharedFund.totalWithdrawn = totalWithdrawn;
    sharedFund.totalRefunded = totalRefunded;
    sharedFund.currentBalance = Math.max(0, totalCollected - totalWithdrawn - totalRefunded);
    sharedFund.contributorCount = uniqueContributors.size;
    // A contributor profile may belong to another user: expose only its public face.
    for (const item of entries) {
      const p = item.contributorProfile;
      if (p) {
        item.contributorProfile = {
          id: p.id,
          name: p.name,
          avatarUrl: p.avatarUrl,
        } as ProfileEntity;
      }
    }
    return sharedFund;
  }

  /**
   * Retrieves all shared funds created by the profile space.
   */
  async findAll(creatorProfileId: string, query: QuerySharedFundsDto): Promise<SharedFundEntity[]> {
    const qb = this.sharedFundRepository
      .createQueryBuilder('sf')
      .leftJoinAndSelect('sf.contributions', 'contribution')
      .leftJoinAndSelect('contribution.person', 'person')
      .leftJoinAndSelect('contribution.contributorProfile', 'contributorProfile')
      .leftJoinAndSelect('contribution.account', 'account')
      .leftJoinAndSelect('sf.defaultAccount', 'defaultAccount')
      .where('sf.creator_profile_id = :creatorProfileId', { creatorProfileId });

    if (!query.includeArchived) {
      qb.andWhere('sf.archived_at IS NULL');
    }

    if (query.status) {
      qb.andWhere('sf.status = :status', { status: query.status });
    }

    qb.orderBy('sf.createdAt', 'DESC');

    const funds = await qb.getMany();
    return funds.map((fund) => this.calculateStats(fund));
  }

  /**
   * Retrieves a specific shared fund by ID with ownership verification and summary statistics.
   */
  async findOne(
    creatorProfileId: string,
    id: string,
    manager?: EntityManager,
  ): Promise<SharedFundEntity> {
    const repo = manager ? manager.getRepository(SharedFundEntity) : this.sharedFundRepository;
    const sharedFund = await repo.findOne({
      where: { id, creatorProfileId },
      relations: {
        contributions: {
          person: true,
          contributorProfile: true,
          account: true,
        },
        fund: true,
        defaultAccount: true,
      },
      order: {
        contributions: {
          createdAt: 'DESC',
        },
      },
    });

    if (!sharedFund) {
      throw new NotFoundException(`Shared fund with ID '${id}' not found`);
    }

    return this.calculateStats(sharedFund);
  }

  /**
   * Creates a new multi-contributor shared fund pool.
   * Business Rules:
   * 1. `isRefundable` defaults to true, and once set is PERMANENTLY LOCKED.
   */
  async create(creatorProfileId: string, dto: CreateSharedFundDto): Promise<SharedFundEntity> {
    const { manager } = this.sharedFundRepository;
    if (
      dto.defaultAccountId &&
      !(await manager.exists(AccountEntity, {
        where: { id: dto.defaultAccountId, profileId: creatorProfileId },
      }))
    ) {
      throw new NotFoundException(`Account with ID '${dto.defaultAccountId}' not found`);
    }
    if (
      dto.fundId &&
      !(await manager.exists(FundEntity, {
        where: { id: dto.fundId, profileId: creatorProfileId },
      }))
    ) {
      throw new NotFoundException(`Fund with ID '${dto.fundId}' not found`);
    }
    const sharedFund = this.sharedFundRepository.create({
      creatorProfileId,
      name: dto.name,
      description: dto.description ?? null,
      targetAmount: dto.targetAmount ?? null,
      isRefundable: dto.isRefundable ?? true,
      allowWithdrawals: dto.allowWithdrawals ?? true,
      defaultAccountId: dto.defaultAccountId ?? null,
      fundId: dto.fundId ?? null,
      status: SharedFundStatus.OPEN,
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    const saved = await this.sharedFundRepository.save(sharedFund);
    return this.findOne(creatorProfileId, saved.id);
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

    if (
      dto.status !== undefined &&
      dto.status !== sharedFund.status &&
      !ALLOWED_STATUS_CHANGES[sharedFund.status].includes(dto.status)
    ) {
      throw new BadRequestException(
        `A shared fund cannot go from '${sharedFund.status}' to '${dto.status}'.`,
      );
    }

    if (dto.status === SharedFundStatus.CLOSED && sharedFund.status !== SharedFundStatus.CLOSED) {
      const remainingBalance = sharedFund.currentBalance ?? 0;
      if (remainingBalance > 0) {
        throw new BadRequestException(
          `Cannot close shared fund with remaining balance of ${remainingBalance.toFixed(2)}. Please distribute or refund contributions first.`,
        );
      }
    }

    if (dto.name !== undefined) sharedFund.name = dto.name;
    if (dto.description !== undefined) sharedFund.description = dto.description;
    if (dto.targetAmount !== undefined) sharedFund.targetAmount = dto.targetAmount;
    if (dto.status !== undefined) sharedFund.status = dto.status;

    await this.sharedFundRepository.save(sharedFund);
    return this.findOne(creatorProfileId, id);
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
   * Promotes a temporary contributor name to a Contact Person ID or registered Profile ID.
   */
  async promoteContributor(
    creatorProfileId: string,
    sharedFundId: string,
    dto: PromoteContributorDto,
  ): Promise<{ message: string; promotedCount: number }> {
    await this.findOne(creatorProfileId, sharedFundId);

    let updateFields: {
      personId?: string | null;
      contributorProfileId?: string | null;
      tempContributorName: null;
    };

    if (dto.personId) {
      const person = await this.personRepository.findOne({
        where: { id: dto.personId, profileId: creatorProfileId },
      });
      if (!person) {
        throw new NotFoundException(`Contact person with ID '${dto.personId}' not found`);
      }
      updateFields = { personId: person.id, contributorProfileId: null, tempContributorName: null };
    } else if (dto.contributorProfileId) {
      // Check if contributorProfileId is actually a contact person ID
      const person = await this.personRepository.findOne({
        where: { id: dto.contributorProfileId, profileId: creatorProfileId },
      });
      if (person) {
        updateFields = {
          personId: person.id,
          contributorProfileId: null,
          tempContributorName: null,
        };
      } else {
        const targetProfile = await this.profileRepository.findOne({
          where: { id: dto.contributorProfileId },
        });
        if (!targetProfile) {
          throw new NotFoundException(
            `Target profile with ID '${dto.contributorProfileId}' not found`,
          );
        }
        updateFields = {
          contributorProfileId: dto.contributorProfileId,
          personId: null,
          tempContributorName: null,
        };
      }
    } else {
      throw new BadRequestException(
        'Must provide either personId or contributorProfileId for promotion',
      );
    }

    const result = await this.contributionRepository.update(
      { sharedFundId, tempContributorName: dto.tempContributorName },
      updateFields,
    );

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(
        `No temporary contributions found matching '${dto.tempContributorName}'`,
      );
    }

    return {
      message: `Promoted contributor '${dto.tempContributorName}' successfully`,
      promotedCount: result.affected,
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
    await this.sharedFundRepository.save(sharedFund);
    return this.findOne(creatorProfileId, id);
  }

  /**
   * Archives a shared fund.
   */
  async archive(creatorProfileId: string, id: string): Promise<SharedFundEntity> {
    const sharedFund = await this.findOne(creatorProfileId, id);
    sharedFund.archivedAt = new Date();
    await this.sharedFundRepository.save(sharedFund);
    return this.findOne(creatorProfileId, id);
  }

  /**
   * Unarchives a shared fund.
   */
  async unarchive(creatorProfileId: string, id: string): Promise<SharedFundEntity> {
    const sharedFund = await this.findOne(creatorProfileId, id);
    sharedFund.archivedAt = null;
    await this.sharedFundRepository.save(sharedFund);
    return this.findOne(creatorProfileId, id);
  }

  /**
   * Soft deletes a shared fund.
   * UC-407: Cannot delete if transaction history exists.
   */
  async delete(creatorProfileId: string, id: string): Promise<{ message: string }> {
    await this.findOne(creatorProfileId, id);

    const count = await this.contributionRepository.count({ where: { sharedFundId: id } });
    if (count > 0) {
      throw new BadRequestException(
        'This fund contains transaction history and cannot be deleted. You can archive or cancel it instead.',
      );
    }

    await this.sharedFundRepository.softDelete(id);
    return { message: 'Shared fund deleted successfully' };
  }
}
