import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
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
import { FundEntity } from '../../../database/entities/fund.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { SharedFundEntity } from '../../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../../database/entities/shared-fund-contribution.entity';
import { CreateSharedFundDto } from '../dto/create-shared-fund.dto';
import { QuerySharedFundsDto } from '../dto/query-shared-funds.dto';
import { UpdateSharedFundDto } from '../dto/update-shared-fund.dto';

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
  ) {}

  /**
   * Helper to dynamically compute balance metrics for a shared fund.
   */
  private calculateStats(sharedFund: SharedFundEntity): SharedFundEntity {
    const entries = sharedFund.contributions || [];
    // Decimal: float sums of many entries drift (0.1 + 0.2 !== 0.3) and the balance check compares them.
    let totalCollected = new Decimal(0);
    let totalWithdrawn = new Decimal(0);
    let totalRefunded = new Decimal(0);
    const uniqueContributors = new Set<string>();

    for (const item of entries) {
      const amt = new Decimal(item.amount || 0).abs();
      if (item.type === SharedFundEntryType.WITHDRAWAL || Number(item.amount) < 0) {
        totalWithdrawn = totalWithdrawn.plus(amt);
      } else if (item.type === SharedFundEntryType.REFUND) {
        totalRefunded = totalRefunded.plus(amt);
      } else {
        totalCollected = totalCollected.plus(amt);
        if (item.personId) {
          uniqueContributors.add(`c:${item.personId}`);
        } else if (item.contributorProfileId) {
          uniqueContributors.add(`p:${item.contributorProfileId}`);
        } else if (item.tempContributorName) {
          uniqueContributors.add(`t:${item.tempContributorName.trim().toLowerCase()}`);
        }
      }
    }

    sharedFund.totalCollected = totalCollected.toNumber();
    sharedFund.totalWithdrawn = totalWithdrawn.toNumber();
    sharedFund.totalRefunded = totalRefunded.toNumber();
    sharedFund.currentBalance = Math.max(
      0,
      totalCollected.minus(totalWithdrawn).minus(totalRefunded).toNumber(),
    );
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
      .leftJoinAndSelect('contribution.category', 'category')
      .leftJoinAndSelect('contribution.place', 'place')
      .leftJoinAndSelect('contribution.collection', 'collection')
      .leftJoinAndSelect('contribution.tags', 'tag')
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
          category: true,
          place: true,
          collection: true,
          tags: true,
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
      throw new NotFoundAppException(ErrorCode.SHARED_FUND_NOT_FOUND);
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
      throw new NotFoundAppException(ErrorCode.SHARED_FUND_ACCOUNT_NOT_FOUND);
    }
    if (
      dto.fundId &&
      !(await manager.exists(FundEntity, {
        where: { id: dto.fundId, profileId: creatorProfileId },
      }))
    ) {
      throw new NotFoundAppException(ErrorCode.SHARED_FUND_LINKED_FUND_NOT_FOUND);
    }
    const sharedFund = this.sharedFundRepository.create({
      creatorProfileId,
      name: dto.name,
      description: dto.description ?? null,
      icon: dto.icon ?? null,
      color: dto.color ?? null,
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
      throw new BadRequestAppException(ErrorCode.SHARED_FUND_INVALID_STATUS_TRANSITION, {
        from: sharedFund.status,
        to: dto.status,
      });
    }

    if (dto.status === SharedFundStatus.CLOSED && sharedFund.status !== SharedFundStatus.CLOSED) {
      const remainingBalance = sharedFund.currentBalance ?? 0;
      if (remainingBalance > 0) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_NON_ZERO_CLOSURE, {
          balance: remainingBalance.toFixed(2),
        });
      }
    }

    if (dto.name !== undefined) sharedFund.name = dto.name;
    if (dto.description !== undefined) sharedFund.description = dto.description;
    if (dto.targetAmount !== undefined) sharedFund.targetAmount = dto.targetAmount;
    if (dto.icon !== undefined) sharedFund.icon = dto.icon;
    if (dto.color !== undefined) sharedFund.color = dto.color;
    if (dto.status !== undefined) sharedFund.status = dto.status;

    await this.sharedFundRepository.save(sharedFund);
    return this.findOne(creatorProfileId, id);
  }

  /**
   * Cancels a shared fund.
   * Business Rules:
   * 1. A shared fund can be cancelled regardless of `isRefundable`. If non-refundable, no refunds are issued to contributors.
   */
  async cancel(creatorProfileId: string, id: string): Promise<SharedFundEntity> {
    const sharedFund = await this.findOne(creatorProfileId, id);

    if (sharedFund.status === SharedFundStatus.CLOSED) {
      throw new BadRequestAppException(ErrorCode.SHARED_FUND_CANCEL_CLOSED);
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
  async delete(creatorProfileId: string, id: string): Promise<void> {
    await this.findOne(creatorProfileId, id);

    const count = await this.contributionRepository.count({ where: { sharedFundId: id } });
    if (count > 0) {
      throw new BadRequestAppException(ErrorCode.SHARED_FUND_DELETE_HAS_TRANSACTIONS);
    }

    await this.sharedFundRepository.softDelete(id);
  }
}
