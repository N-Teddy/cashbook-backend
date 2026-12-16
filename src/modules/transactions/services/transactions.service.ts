import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import {
  AccountEntity,
  AttachmentEntity,
  ProfileEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../../database/entities';
import { BalanceGuardService } from '../../ledger/services/balance-guard.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { CreateTransactionDto } from '../dto';
import { GENERIC_TRANSACTION_TYPES, OUTFLOW_TYPES } from '../transaction-types.constants';
import { TransactionQueryService } from './transaction-query.service';
import { TransactionRefsService } from './transaction-refs.service';

/** Posts new income, expense and gift transactions (also used by template execution). */
@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    private readonly refs: TransactionRefsService,
    private readonly balanceGuard: BalanceGuardService,
    private readonly currencyService: CurrencyService,
    private readonly transactionQueryService: TransactionQueryService,
  ) {}

  /**
   * Creates a new financial transaction in the active profile space.
   * Business Rules:
   * 1. Currency must match the profile base currency.
   * 2. Accounts, Funds, Places, Collections, People, Categories, Tags must exist and belong to profile space.
   * 3. Split source amounts must sum strictly to total transaction amount.
   * 4. Accounts cannot have negative balances on outflow transactions.
   */
  async create(profileId: string, dto: CreateTransactionDto): Promise<TransactionEntity> {
    // 1. Profile & Currency Check
    const profile = await this.profileRepository.findOne({
      where: { id: profileId },
      select: { id: true, currency: true },
    });
    if (!profile) {
      throw new NotFoundException(`Profile with ID '${profileId}' not found`);
    }

    if (!GENERIC_TRANSACTION_TYPES.includes(dto.type)) {
      throw new BadRequestException(
        `Type '${dto.type}' has its own endpoint (transfers, reconcile, people, funds) and cannot be created here.`,
      );
    }

    this.currencyService.assertValidCurrency(dto.currency);
    this.currencyService.assertValidAmount(dto.amount, dto.currency);
    dto.amount = this.currencyService.round(dto.amount, dto.currency);

    if (profile.currency !== dto.currency) {
      throw new BadRequestException(
        `Transaction currency '${dto.currency}' must match profile base currency '${profile.currency}'`,
      );
    }

    // 2. Primary Account Check
    const primaryAccount = await this.accountRepository.findOne({
      where: { id: dto.accountId, profileId },
    });
    if (!primaryAccount) {
      throw new NotFoundException(`Primary Account with ID '${dto.accountId}' not found`);
    }
    if (primaryAccount.archivedAt) {
      throw new BadRequestException(
        `Primary Account '${primaryAccount.name}' is archived and cannot process transactions.`,
      );
    }
    if (primaryAccount.currency !== dto.currency) {
      throw new BadRequestException(
        `Transaction currency '${dto.currency}' does not match account currency '${primaryAccount.currency}'`,
      );
    }

    // 3. Optional references: owned, not archived, collection still open
    if (dto.fundId) await this.refs.fund(profileId, dto.fundId);
    if (dto.collectionId) await this.refs.openCollection(profileId, dto.collectionId);
    if (dto.placeId) await this.refs.place(profileId, dto.placeId);
    if (dto.categorySlug) await this.refs.category(profileId, dto.categorySlug);
    const people = await this.refs.people(profileId, dto.personIds ?? []);
    const tags = await this.refs.tags(profileId, dto.tagSlugs ?? []);

    // 4. Split Sources Validation
    const splitSources = dto.splitSources ?? [];
    const isSplit = splitSources.length > 0;
    const isOutflow = OUTFLOW_TYPES.includes(dto.type);

    if (isSplit && !isOutflow) {
      throw new BadRequestException(
        `Split funding sources are only allowed on outflow transactions, not '${dto.type}'`,
      );
    }

    if (isSplit) {
      const accountIds = splitSources.map((s) => s.accountId);

      // Check for duplicates
      if (new Set(accountIds).size !== accountIds.length) {
        throw new BadRequestException(
          'Duplicate funding accounts are not allowed in split sources',
        );
      }

      // Validate and round split amounts
      for (const s of splitSources) {
        this.currencyService.assertValidAmount(s.amount, dto.currency);
        s.amount = this.currencyService.round(s.amount, dto.currency);
      }

      // Check sum matching
      const totalSplit = this.currencyService.round(
        splitSources.reduce((sum, s) => sum + s.amount, 0),
        dto.currency,
      );
      if (Math.abs(totalSplit - dto.amount) > 0.0001) {
        throw new BadRequestException(
          `Sum of split funding sources (${totalSplit}) does not match total transaction amount (${dto.amount})`,
        );
      }

      // Check split accounts existence and archived status
      const splitAccounts = await this.accountRepository.find({
        where: { id: In(accountIds), profileId },
      });

      if (splitAccounts.length !== accountIds.length) {
        throw new NotFoundException('One or more funding accounts in split sources were not found');
      }

      for (const acc of splitAccounts) {
        if (acc.archivedAt) {
          throw new BadRequestException(
            `Funding account '${acc.name}' is archived and cannot process transactions.`,
          );
        }
      }
    }

    // 5 & 6. Account Balance Guards & Persistence inside Database Transaction
    return this.transactionRepository.manager.transaction(async (manager) => {
      // Lock accounts involved in the transaction for pessimistic write
      if (isOutflow) {
        // Sorted lock order, like transfers, so two split payments can't deadlock each other.
        const charges = isSplit
          ? [...splitSources].sort((a, b) => a.accountId.localeCompare(b.accountId))
          : [{ accountId: primaryAccount.id, amount: dto.amount }];
        for (const charge of charges) {
          const acc = await this.balanceGuard.lockActiveAccount(
            manager,
            profileId,
            charge.accountId,
          );
          await this.balanceGuard.assertSpendable(manager, profileId, acc, charge.amount);
        }
      }
      const transaction = manager.create(TransactionEntity, {
        profileId,
        type: dto.type,
        amount: dto.amount,
        currency: dto.currency,
        date: new Date(dto.date),
        description: dto.description ?? null,
        accountId: dto.accountId,
        fundId: dto.fundId ?? null,
        collectionId: dto.collectionId ?? null,
        placeId: dto.placeId ?? null,
        categorySlug: dto.categorySlug ?? null,
        isReversed: false,
        syncStatus: DEFAULT_SYNC_STATUS,
        people,
        tags,
      });

      const savedTransaction = await manager.save(transaction);

      // Save split sources if provided
      if (isSplit) {
        const splitEntities = dto.splitSources?.map((s) =>
          manager.create(TransactionSplitSourceEntity, {
            transactionId: savedTransaction.id,
            accountId: s.accountId,
            amount: s.amount,
          }),
        );
        await manager.save(splitEntities);
      }

      // Save attachments if provided
      if (dto.attachments && dto.attachments.length > 0) {
        const attachmentEntities = dto.attachments.map((att) =>
          manager.create(AttachmentEntity, {
            transactionId: savedTransaction.id,
            fileUrl: att.fileUrl,
            type: att.type ?? null,
          }),
        );
        await manager.save(attachmentEntities);
      }

      return this.transactionQueryService.findOne(profileId, savedTransaction.id, manager);
    });
  }
}
