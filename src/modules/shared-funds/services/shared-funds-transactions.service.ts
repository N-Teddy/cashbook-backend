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
import { PersonEntity } from '../../../database/entities/person.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { SharedFundEntity } from '../../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../../database/entities/shared-fund-contribution.entity';
import { CurrencyService } from '../../reference/services/currency.service';
import { TransactionRefsService } from '../../transactions/services/transaction-refs.service';
import {
  CreateContributionDto,
  RecordWithdrawalDto,
  RefundContributionDto,
  RefundContributorDto,
  SharedEntryLabelsDto,
} from '../dto';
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
    private readonly refs: TransactionRefsService,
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

    const { personId, contributorProfileId, tempContributorName } = await this.contributorOf(
      creatorProfileId,
      dto,
    );

    if (!personId && !contributorProfileId && !tempContributorName) {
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
      tempContributorName,
      accountId: dto.accountId ?? null,
      type: SharedFundEntryType.CONTRIBUTION,
      amount: validContributionAmount,
      currency: dto.currency,
      note: dto.note ?? null,
      ...(await this.labelsOf(creatorProfileId, dto)),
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

      const recipient = await this.contributorOf(creatorProfileId, dto);
      const withdrawal = manager.create(SharedFundContributionEntity, {
        sharedFundId: sharedFund.id,
        ...recipient,
        accountId: dto.accountId ?? null,
        type: SharedFundEntryType.WITHDRAWAL,
        amount: validWithdrawalAmount,
        currency: dto.currency,
        note: dto.note?.trim() || null,
        purpose: dto.purpose?.trim() || null,
        handoff: dto.handoff ?? false,
        ...(await this.labelsOf(creatorProfileId, dto)),
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      await manager.save(withdrawal);

      return {
        sharedFundId: sharedFund.id,
        amount: validWithdrawalAmount,
      };
    });
  }

  /** The labels named in `dto`, checked like a transaction's; what it leaves out is left out here. */
  private async labelsOf(profileId: string, dto: SharedEntryLabelsDto) {
    if (dto.categorySlug) await this.refs.category(profileId, dto.categorySlug);
    if (dto.placeId) await this.refs.place(profileId, dto.placeId);
    if (dto.collectionId) await this.refs.openCollection(profileId, dto.collectionId);
    return {
      ...(dto.categorySlug !== undefined ? { categorySlug: dto.categorySlug || null } : {}),
      ...(dto.placeId !== undefined ? { placeId: dto.placeId } : {}),
      ...(dto.collectionId !== undefined ? { collectionId: dto.collectionId } : {}),
      ...(dto.tagSlugs !== undefined
        ? { tags: await this.refs.tags(profileId, dto.tagSlugs ?? []) }
        : {}),
    };
  }

  /** Changes the labels of a recorded entry; money, people and accounts never change. */
  async updateLabels(
    creatorProfileId: string,
    sharedFundId: string,
    entryId: string,
    dto: SharedEntryLabelsDto,
  ): Promise<SharedFundContributionEntity> {
    const sharedFund = await this.sharedFundsService.findOne(creatorProfileId, sharedFundId);
    const known = sharedFund.contributions.find((e) => e.id === entryId);
    if (!known) throw new NotFoundAppException(ErrorCode.SHARED_FUND_CONTRIBUTION_NOT_FOUND);
    // A value the entry already has is kept as it is, even when it has been archived since.
    const labels = await this.labelsOf(creatorProfileId, {
      ...(dto.categorySlug !== known.categorySlug ? { categorySlug: dto.categorySlug } : {}),
      ...(dto.placeId !== known.placeId ? { placeId: dto.placeId } : {}),
      ...(dto.collectionId !== known.collectionId ? { collectionId: dto.collectionId } : {}),
      tagSlugs: dto.tagSlugs,
    });
    // Without its relations loaded, the columns decide.
    const entry = await this.contributionRepository.findOneOrFail({ where: { id: entryId } });
    await this.contributionRepository.save(Object.assign(entry, labels));
    return this.contributionRepository.findOneOrFail({
      where: { id: entryId },
      relations: { category: true, place: true, collection: true, tags: true },
    });
  }

  /**
   * Who an entry is about: a contact, a registered profile, or a name typed for this fund only.
   * A contributorProfileId that is really a contact ID is treated as the contact.
   */
  private async contributorOf(
    creatorProfileId: string,
    dto: { personId?: string; contributorProfileId?: string; tempContributorName?: string },
  ): Promise<{
    personId: string | null;
    contributorProfileId: string | null;
    tempContributorName: string | null;
  }> {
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

    return {
      personId,
      contributorProfileId,
      tempContributorName:
        personId || contributorProfileId ? null : dto.tempContributorName?.trim() || null,
    };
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
        note: dto.note?.trim() || null,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      return manager.save(refund);
    });
  }

  /**
   * Refunds part or all of one contributor's money: up to what they put in minus what they were
   * already refunded, and never more than the fund holds.
   */
  async refundContributor(
    creatorProfileId: string,
    sharedFundId: string,
    dto: RefundContributorDto,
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
      const who = await this.contributorOf(creatorProfileId, dto);
      if (!who.personId && !who.contributorProfileId && !who.tempContributorName) {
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
      const currency = sharedFund.contributions[0]?.currency;
      if (!currency) throw new BadRequestAppException(ErrorCode.SHARED_FUND_CONTRIBUTOR_NOT_FOUND);
      this.currencyService.assertValidAmount(dto.amount, currency);
      const amount = this.currencyService.round(dto.amount, currency);

      const same = (e: SharedFundContributionEntity) =>
        who.personId
          ? e.personId === who.personId
          : who.contributorProfileId
            ? e.contributorProfileId === who.contributorProfileId
            : !e.personId &&
              !e.contributorProfileId &&
              e.tempContributorName?.trim().toLowerCase() ===
                who.tempContributorName?.toLowerCase();
      let refundable = new Decimal(0);
      for (const e of sharedFund.contributions.filter(same)) {
        if (e.type === SharedFundEntryType.CONTRIBUTION) refundable = refundable.plus(e.amount);
        if (e.type === SharedFundEntryType.REFUND) refundable = refundable.minus(e.amount);
      }
      if (refundable.lte(0)) {
        throw new NotFoundAppException(ErrorCode.SHARED_FUND_CONTRIBUTOR_NOT_FOUND);
      }
      if (refundable.lt(amount)) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_REFUND_ABOVE_CONTRIBUTED, {
          refundable: refundable.toNumber(),
          currency,
        });
      }
      const available = sharedFund.currentBalance ?? 0;
      if (available < amount) {
        throw new BadRequestAppException(ErrorCode.SHARED_FUND_INSUFFICIENT_BALANCE_FOR_REFUND, {
          available: available.toFixed(2),
          refund: amount.toFixed(2),
        });
      }
      return manager.save(
        manager.create(SharedFundContributionEntity, {
          sharedFundId: sharedFund.id,
          ...who,
          accountId: dto.accountId ?? null,
          type: SharedFundEntryType.REFUND,
          amount,
          currency,
          note: dto.note?.trim() || null,
          ...(await this.labelsOf(creatorProfileId, dto)),
          syncStatus: DEFAULT_SYNC_STATUS,
        }),
      );
    });
  }
}
