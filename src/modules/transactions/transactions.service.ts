import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../common/constants/sync-status.constants';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import { applyPagination } from '../../common/utils/pagination.util';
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
} from '../../database/entities';
import { UploadService } from '../upload/upload.service';
import {
  CreateTransactionDto,
  QueryTransactionsDto,
  ReverseTransactionDto,
  UpdateTransactionMetadataDto,
} from './dto';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(TransactionSplitSourceEntity)
    private readonly splitSourceRepository: Repository<TransactionSplitSourceEntity>,
    @InjectRepository(AttachmentEntity)
    private readonly attachmentRepository: Repository<AttachmentEntity>,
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
    private readonly uploadService: UploadService,
  ) {}

  /**
   * Retrieves transactions for the active profile with filtering and pagination.
   */
  async findAll(profileId: string, query: QueryTransactionsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.account', 'account')
      .leftJoinAndSelect('transaction.fund', 'fund')
      .leftJoinAndSelect('transaction.collection', 'collection')
      .leftJoinAndSelect('transaction.place', 'place')
      .leftJoinAndSelect('transaction.category', 'category')
      .leftJoinAndSelect('transaction.splitSources', 'splitSources')
      .leftJoinAndSelect('splitSources.account', 'splitAccount')
      .leftJoinAndSelect('transaction.attachments', 'attachments')
      .leftJoinAndSelect('transaction.people', 'people')
      .leftJoinAndSelect('transaction.tags', 'tags')
      .where('transaction.profile_id = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('transaction.archived_at IS NULL');
    }

    if (query.accountId) {
      qb.andWhere('(transaction.account_id = :accountId OR splitSources.account_id = :accountId)', {
        accountId: query.accountId,
      });
    }

    if (query.fundId) {
      qb.andWhere('transaction.fund_id = :fundId', { fundId: query.fundId });
    }

    if (query.collectionId) {
      qb.andWhere('transaction.collection_id = :collectionId', {
        collectionId: query.collectionId,
      });
    }

    if (query.placeId) {
      qb.andWhere('transaction.place_id = :placeId', {
        placeId: query.placeId,
      });
    }

    if (query.categorySlug) {
      qb.andWhere('transaction.category_slug = :categorySlug', {
        categorySlug: query.categorySlug,
      });
    }

    if (query.tagSlug) {
      qb.andWhere('tags.slug = :tagSlug', { tagSlug: query.tagSlug });
    }

    if (query.type) {
      qb.andWhere('transaction.type = :type', { type: query.type });
    }

    if (query.startDate) {
      qb.andWhere('transaction.date >= :startDate', {
        startDate: new Date(query.startDate),
      });
    }

    if (query.endDate) {
      qb.andWhere('transaction.date <= :endDate', {
        endDate: new Date(query.endDate),
      });
    }

    if (query.isReversed !== undefined) {
      qb.andWhere('transaction.is_reversed = :isReversed', {
        isReversed: query.isReversed,
      });
    }

    qb.orderBy('transaction.date', 'DESC').addOrderBy('transaction.created_at', 'DESC');

    applyPagination(qb, { page, limit });

    const [data, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return {
      data,
      total,
      page,
      limit,
      totalPages,
    };
  }

  /**
   * Finds a single transaction by ID for the active profile space.
   */
  async findOne(profileId: string, id: string): Promise<TransactionEntity> {
    const transaction = await this.transactionRepository.findOne({
      where: { id, profileId },
      relations: {
        account: true,
        fund: true,
        collection: true,
        place: true,
        category: true,
        splitSources: {
          account: true,
        },
        attachments: true,
        people: true,
        tags: true,
        reversesTransaction: true,
      },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction with ID '${id}' not found`);
    }

    return transaction;
  }

  /**
   * Helper method to compute available net balance of an account from transaction history.
   */
  async getAccountBalance(profileId: string, accountId: string): Promise<number> {
    // 1. Inflows to account (primary account on non-reversed income or positive adjustment)
    const inflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('(t.type = :incomeType OR (t.type = :adjType AND t.amount > 0))', {
        incomeType: TransactionType.INCOME,
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const inflows = parseFloat(inflowsResult?.sum || '0');

    // 2. Primary Outflows (where no split sources exist)
    const primaryOutflowsResult = await this.transactionRepository
      .createQueryBuilder('t')
      .leftJoin('t.splitSources', 'ss')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('t.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .andWhere('ss.id IS NULL') // No split sources
      .andWhere('(t.type IN (:...outflowTypes) OR (t.type = :adjType AND t.amount < 0))', {
        outflowTypes: [
          TransactionType.EXPENSE,
          TransactionType.TRANSFER,
          TransactionType.DEBT,
          TransactionType.GIFT,
          TransactionType.CONTRIBUTION,
        ],
        adjType: TransactionType.ADJUSTMENT,
      })
      .getRawOne();

    const primaryOutflows = parseFloat(primaryOutflowsResult?.sum || '0');

    // 3. Split Outflows (where this account was a funding split source)
    const splitOutflowsResult = await this.splitSourceRepository
      .createQueryBuilder('ss')
      .innerJoin('ss.transaction', 't')
      .select('COALESCE(SUM(ss.amount), 0)', 'sum')
      .where('t.profile_id = :profileId', { profileId })
      .andWhere('ss.account_id = :accountId', { accountId })
      .andWhere('t.is_reversed = false')
      .andWhere('t.reverses_transaction_id IS NULL')
      .andWhere('t.archived_at IS NULL')
      .getRawOne();

    const splitOutflows = parseFloat(splitOutflowsResult?.sum || '0');

    return inflows - primaryOutflows - splitOutflows;
  }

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

    if (isSplit) {
      const accountIds = splitSources.map((s) => s.accountId);

      // Check for duplicates
      if (new Set(accountIds).size !== accountIds.length) {
        throw new BadRequestException(
          'Duplicate funding accounts are not allowed in split sources',
        );
      }

      // Check sum matching
      const totalSplit = splitSources.reduce((sum, s) => sum + s.amount, 0);
      if (Math.abs(totalSplit - dto.amount) > 0.001) {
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

    // 5. Account Balance Guards for Outflows
    const isOutflow = [
      TransactionType.EXPENSE,
      TransactionType.TRANSFER,
      TransactionType.DEBT,
      TransactionType.GIFT,
      TransactionType.CONTRIBUTION,
    ].includes(dto.type);

    if (isOutflow) {
      if (isSplit) {
        for (const splitSource of splitSources) {
          const acc = splitAccountsMap.get(splitSource.accountId);
          if (acc) {
            const currentBalance = await this.getAccountBalance(profileId, acc.id);
            if (currentBalance < splitSource.amount) {
              throw new BadRequestException(
                `Insufficient funds in account '${acc.name}'. Available balance: ${currentBalance}, required: ${splitSource.amount}`,
              );
            }
          }
        }
      } else {
        const currentBalance = await this.getAccountBalance(profileId, primaryAccount.id);
        if (currentBalance < dto.amount) {
          throw new BadRequestException(
            `Insufficient funds in account '${primaryAccount.name}'. Available balance: ${currentBalance}, required: ${dto.amount}`,
          );
        }
      }
    }

    // 6. Persistence inside Database Transaction
    return this.transactionRepository.manager.transaction(async (manager) => {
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

      return this.findOne(profileId, savedTransaction.id);
    });
  }

  /**
   * Reverses an existing transaction.
   * Business Rules:
   * 1. Original transaction is marked as `is_reversed = true`.
   * 2. A reversing transaction is created with type `ADJUSTMENT` and reverses_transaction_id set to original ID.
   */
  async reverse(
    profileId: string,
    id: string,
    dto: ReverseTransactionDto,
  ): Promise<TransactionEntity> {
    const original = await this.findOne(profileId, id);

    if (original.isReversed) {
      throw new BadRequestException('Transaction is already reversed.');
    }

    if (original.reversesTransactionId) {
      throw new BadRequestException('Cannot reverse a transaction that is itself a reversal.');
    }

    return this.transactionRepository.manager.transaction(async (manager) => {
      original.isReversed = true;
      await manager.save(original);

      const reversalDate = dto.reversalDate ? new Date(dto.reversalDate) : new Date();
      const reasonText = dto.reason ? `: ${dto.reason}` : '';

      const reversal = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.ADJUSTMENT,
        amount: original.amount,
        currency: original.currency,
        date: reversalDate,
        description: `Reversal of transaction ${original.id}${reasonText}`,
        accountId: original.accountId,
        fundId: original.fundId ?? null,
        collectionId: original.collectionId ?? null,
        placeId: original.placeId ?? null,
        categorySlug: original.categorySlug ?? null,
        reversesTransactionId: original.id,
        isReversed: false,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      const savedReversal = await manager.save(reversal);
      return this.findOne(profileId, savedReversal.id);
    });
  }

  /**
   * Updates non-financial metadata of a transaction.
   * Financial fields (amount, type, currency, accountId, split sources) are immutable.
   */
  async updateMetadata(
    profileId: string,
    id: string,
    dto: UpdateTransactionMetadataDto,
  ): Promise<TransactionEntity> {
    const transaction = await this.findOne(profileId, id);

    if (dto.description !== undefined) {
      transaction.description = dto.description;
    }

    if (dto.categorySlug !== undefined) {
      if (dto.categorySlug) {
        const category = await this.categoryRepository.findOne({
          where: [
            { slug: dto.categorySlug, profileId },
            { slug: dto.categorySlug, profileId: IsNull() },
          ],
        });
        if (!category) {
          throw new NotFoundException(`Category with slug '${dto.categorySlug}' not found`);
        }
        transaction.categorySlug = dto.categorySlug;
      } else {
        transaction.categorySlug = null;
      }
    }

    if (dto.collectionId !== undefined) {
      if (dto.collectionId) {
        const collection = await this.collectionRepository.findOne({
          where: { id: dto.collectionId, profileId },
        });
        if (!collection) {
          throw new NotFoundException(`Collection with ID '${dto.collectionId}' not found`);
        }
        transaction.collectionId = dto.collectionId;
      } else {
        transaction.collectionId = null;
      }
    }

    if (dto.placeId !== undefined) {
      if (dto.placeId) {
        const place = await this.placeRepository.findOne({
          where: { id: dto.placeId, profileId },
        });
        if (!place) {
          throw new NotFoundException(`Place with ID '${dto.placeId}' not found`);
        }
        transaction.placeId = dto.placeId;
      } else {
        transaction.placeId = null;
      }
    }

    if (dto.fundId !== undefined) {
      if (dto.fundId) {
        const fund = await this.fundRepository.findOne({
          where: { id: dto.fundId, profileId },
        });
        if (!fund) {
          throw new NotFoundException(`Fund with ID '${dto.fundId}' not found`);
        }
        transaction.fundId = dto.fundId;
      } else {
        transaction.fundId = null;
      }
    }

    if (dto.personIds !== undefined) {
      if (dto.personIds.length > 0) {
        const people = await this.personRepository.find({
          where: { id: In(dto.personIds), profileId },
        });
        if (people.length !== dto.personIds.length) {
          throw new NotFoundException(
            'One or more Person IDs were not found or do not belong to active profile space',
          );
        }
        transaction.people = people;
      } else {
        transaction.people = [];
      }
    }

    if (dto.tagSlugs !== undefined) {
      if (dto.tagSlugs.length > 0) {
        const tags = await this.tagRepository.find({
          where: [
            { slug: In(dto.tagSlugs), profileId },
            { slug: In(dto.tagSlugs), profileId: IsNull() },
          ],
        });
        if (tags.length !== dto.tagSlugs.length) {
          throw new NotFoundException('One or more Tag slugs were not found');
        }
        transaction.tags = tags;
      } else {
        transaction.tags = [];
      }
    }

    await this.transactionRepository.save(transaction);
    return this.findOne(profileId, id);
  }

  /**
   * Archives a transaction.
   */
  async archive(profileId: string, id: string): Promise<TransactionEntity> {
    const transaction = await this.findOne(profileId, id);
    transaction.archivedAt = new Date();
    await this.transactionRepository.save(transaction);
    return this.findOne(profileId, id);
  }

  /**
   * Unarchives a transaction.
   */
  async unarchive(profileId: string, id: string): Promise<TransactionEntity> {
    const transaction = await this.findOne(profileId, id);
    transaction.archivedAt = null;
    await this.transactionRepository.save(transaction);
    return this.findOne(profileId, id);
  }

  /**
   * Soft deletes a transaction.
   */
  async delete(profileId: string, id: string): Promise<{ message: string }> {
    await this.findOne(profileId, id);
    await this.transactionRepository.softDelete(id);
    return { message: 'Transaction deleted successfully' };
  }

  /**
   * Uploads a file attachment for a transaction.
   */
  async uploadAttachment(
    profileId: string,
    transactionId: string,
    file: Express.Multer.File,
  ): Promise<AttachmentEntity> {
    if (!file) {
      throw new BadRequestException('File must be provided');
    }
    const transaction = await this.findOne(profileId, transactionId);
    const uploaded = await this.uploadService.uploadFile(file, 'transactions/attachments');

    const attachment = this.attachmentRepository.create({
      transactionId: transaction.id,
      transaction,
      fileUrl: uploaded.url,
      type: file.mimetype.startsWith('image/') ? 'image' : 'document',
    });

    return this.attachmentRepository.save(attachment);
  }
}
