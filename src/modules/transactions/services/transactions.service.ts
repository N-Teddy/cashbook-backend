import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { CollectionStatus } from '../../../common/enums/collection-status.enum';
import {
  AccountEntity,
  AttachmentEntity,
  CategoryEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  ProfileEntity,
  TagEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { CreateTransactionDto } from '../dto';
import { GENERIC_TRANSACTION_TYPES, OUTFLOW_TYPES } from '../transaction-types.constants';
import { TransactionQueryService } from './transaction-query.service';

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
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(CollectionEntity)
    private readonly collectionRepository: Repository<CollectionEntity>,
    @InjectRepository(PlaceEntity)
    private readonly placeRepository: Repository<PlaceEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(TagEntity)
    private readonly tagRepository: Repository<TagEntity>,
    private readonly ledgerService: LedgerService,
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

    // 3. Optional Entity Checks
    let fund: FundEntity | null = null;
    if (dto.fundId) {
      fund = await this.fundRepository.findOne({
        where: { id: dto.fundId, profileId },
      });
      if (!fund) {
        throw new NotFoundException(`Fund with ID '${dto.fundId}' not found`);
      }
      if (fund.archivedAt) {
        throw new BadRequestException(`Fund '${fund.name}' is archived.`);
      }
    }

    let collection: CollectionEntity | null = null;
    if (dto.collectionId) {
      collection = await this.collectionRepository.findOne({
        where: { id: dto.collectionId, profileId },
      });
      if (!collection) {
        throw new NotFoundException(`Collection with ID '${dto.collectionId}' not found`);
      }
      if (collection.archivedAt) {
        throw new BadRequestException(`Collection '${collection.name}' is archived.`);
      }
      if (collection.status !== CollectionStatus.ACTIVE) {
        throw new BadRequestException(`Collection '${collection.name}' is ${collection.status}.`);
      }
    }

    let place: PlaceEntity | null = null;
    if (dto.placeId) {
      place = await this.placeRepository.findOne({
        where: { id: dto.placeId, profileId },
      });
      if (!place) {
        throw new NotFoundException(`Place with ID '${dto.placeId}' not found`);
      }
      if (place.archivedAt) {
        throw new BadRequestException(`Place '${place.name}' is archived.`);
      }
    }

    let category: CategoryEntity | null = null;
    if (dto.categorySlug) {
      category = await this.categoryRepository.findOne({
        where: [
          { slug: dto.categorySlug, profileId },
          { slug: dto.categorySlug, profileId: IsNull() },
        ],
      });
      if (!category) {
        throw new NotFoundException(`Category with slug '${dto.categorySlug}' not found`);
      }
      if (category.archivedAt) {
        throw new BadRequestException(`Category '${category.name}' is archived.`);
      }
    }

    let people: PersonEntity[] = [];
    if (dto.personIds && dto.personIds.length > 0) {
      people = await this.personRepository.find({
        where: { id: In(dto.personIds), profileId },
      });
      if (people.length !== dto.personIds.length) {
        throw new NotFoundException(
          'One or more Person IDs were not found or do not belong to active profile space',
        );
      }
    }

    let tags: TagEntity[] = [];
    if (dto.tagSlugs && dto.tagSlugs.length > 0) {
      tags = await this.tagRepository.find({
        where: [
          { slug: In(dto.tagSlugs), profileId },
          { slug: In(dto.tagSlugs), profileId: IsNull() },
        ],
      });
      if (tags.length !== dto.tagSlugs.length) {
        throw new NotFoundException('One or more Tag slugs were not found');
      }
    }

    // 4. Split Sources Validation
    const splitSources = dto.splitSources ?? [];
    const isSplit = splitSources.length > 0;
    const splitAccountsMap = new Map<string, AccountEntity>();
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
        splitAccountsMap.set(acc.id, acc);
      }
    }

    // 5 & 6. Account Balance Guards & Persistence inside Database Transaction
    return this.transactionRepository.manager.transaction(async (manager) => {
      // Lock accounts involved in the transaction for pessimistic write
      if (isOutflow) {
        if (isSplit) {
          for (const splitSource of splitSources) {
            const acc = splitAccountsMap.get(splitSource.accountId);
            if (acc) {
              // Lock the account row
              await manager.findOne(AccountEntity, {
                where: { id: acc.id, profileId },
                lock: { mode: 'pessimistic_write' },
              });

              const currentBalance = await this.ledgerService.getAccountBalance(
                profileId,
                acc.id,
                manager,
              );
              if (currentBalance < splitSource.amount) {
                throw new BadRequestException(
                  `Insufficient funds in account '${acc.name}'. Available balance: ${currentBalance}, required: ${splitSource.amount}`,
                );
              }
            }
          }
        } else {
          // Lock primary account row
          await manager.findOne(AccountEntity, {
            where: { id: primaryAccount.id, profileId },
            lock: { mode: 'pessimistic_write' },
          });

          const currentBalance = await this.ledgerService.getAccountBalance(
            profileId,
            primaryAccount.id,
            manager,
          );
          if (currentBalance < dto.amount) {
            throw new BadRequestException(
              `Insufficient funds in account '${primaryAccount.name}'. Available balance: ${currentBalance}, required: ${dto.amount}`,
            );
          }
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
