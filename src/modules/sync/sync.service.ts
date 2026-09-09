import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  EntityTarget,
  In,
  IsNull,
  MoreThanOrEqual,
  ObjectLiteral,
  Repository,
} from 'typeorm';
import {
  AccountEntity,
  AttachmentEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  TagEntity,
  TemplateEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../database/entities';
import { LedgerService } from '../ledger/ledger.service';
import { CurrencyService } from '../reference/currency.service';
import { SyncPullDto, SyncPushDto } from './dto';

@Injectable()
export class SyncService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(CollectionEntity)
    private readonly collectionRepository: Repository<CollectionEntity>,
    @InjectRepository(PlaceEntity)
    private readonly placeRepository: Repository<PlaceEntity>,
    @InjectRepository(TemplateEntity)
    private readonly templateRepository: Repository<TemplateEntity>,
    private readonly ledgerService: LedgerService,
    private readonly currencyService: CurrencyService,
  ) {}

  /**
   * Helper to ensure an existing record isn't hijacked/overwritten by another profile.
   */
  private async validateAndSaveEntity(
    manager: EntityManager,
    entityClass: EntityTarget<ObjectLiteral>,
    item: Record<string, unknown>,
    profileId: string,
  ): Promise<void> {
    if (item.id && typeof item.id === 'string') {
      const existing = (await manager.findOne(entityClass, {
        where: { id: item.id },
        withDeleted: true,
      })) as { profileId?: string } | null;
      if (existing?.profileId && existing.profileId !== profileId) {
        throw new ForbiddenException(
          `Security violation: Cannot mutate record '${item.id}' belonging to another profile.`,
        );
      }
    }

    const entity = manager.create(entityClass, {
      ...item,
      profileId,
      syncStatus: 'synced',
    });
    await manager.save(entityClass, entity);
  }

  private async validateTransactionForeignKeys(
    manager: EntityManager,
    item: Record<string, unknown>,
    profileId: string,
  ): Promise<void> {
    const accountId = item.accountId as string | undefined;
    const fundId = item.fundId as string | undefined;
    const collectionId = item.collectionId as string | undefined;
    const placeId = item.placeId as string | undefined;

    // Verify account belongs to profile and acquire pessimistic lock
    if (accountId) {
      const acc = await manager.findOne(AccountEntity, {
        where: { id: accountId, profileId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!acc) {
        throw new BadRequestException(`Account ${accountId} not found in profile ${profileId}`);
      }
    }

    // Verify fund belongs to profile
    if (fundId) {
      const fund = await manager.findOne(FundEntity, {
        where: { id: fundId, profileId },
      });
      if (!fund) {
        throw new BadRequestException(`Fund ${fundId} not found in profile ${profileId}`);
      }
    }

    // Verify collection belongs to profile
    if (collectionId) {
      const collection = await manager.findOne(CollectionEntity, {
        where: { id: collectionId, profileId },
      });
      if (!collection) {
        throw new BadRequestException(
          `Collection ${collectionId} not found in profile ${profileId}`,
        );
      }
    }

    // Verify place belongs to profile
    if (placeId) {
      const place = await manager.findOne(PlaceEntity, {
        where: { id: placeId, profileId },
      });
      if (!place) {
        throw new BadRequestException(`Place ${placeId} not found in profile ${profileId}`);
      }
    }
  }

  private async saveTransactionWithRelations(
    manager: EntityManager,
    item: Record<string, unknown>,
    profileId: string,
  ): Promise<TransactionEntity> {
    const splitSourcesData = Array.isArray(item.splitSources) ? item.splitSources : [];
    const attachmentsData = Array.isArray(item.attachments) ? item.attachments : [];
    const personIds: string[] = Array.isArray(item.personIds)
      ? (item.personIds as string[])
      : Array.isArray(item.people)
        ? (item.people as Array<{ id: string }>)
            .map((p) => (typeof p === 'string' ? p : p.id))
            .filter(Boolean)
        : [];
    const tagSlugs: string[] = Array.isArray(item.tagSlugs)
      ? (item.tagSlugs as string[])
      : Array.isArray(item.tags)
        ? (item.tags as Array<{ slug: string }>)
            .map((t) => (typeof t === 'string' ? t : t.slug))
            .filter(Boolean)
        : [];

    const {
      splitSources: _s,
      attachments: _a,
      people: _p,
      tags: _t,
      personIds: _pi,
      tagSlugs: _ts,
      ...cleanItem
    } = item;

    if (cleanItem.id && typeof cleanItem.id === 'string') {
      const existing = await manager.findOne(TransactionEntity, {
        where: { id: cleanItem.id },
        withDeleted: true,
      });
      if (existing?.profileId && existing.profileId !== profileId) {
        throw new ForbiddenException(
          `Security violation: Cannot mutate transaction '${cleanItem.id}' belonging to another profile.`,
        );
      }
    }

    let people: PersonEntity[] = [];
    if (personIds.length > 0) {
      people = await manager.find(PersonEntity, {
        where: { id: In(personIds), profileId },
      });
    }

    let tags: TagEntity[] = [];
    if (tagSlugs.length > 0) {
      tags = await manager.find(TagEntity, {
        where: [
          { slug: In(tagSlugs), profileId },
          { slug: In(tagSlugs), profileId: IsNull() },
        ],
      });
    }

    const tx = manager.create(TransactionEntity, {
      ...cleanItem,
      profileId,
      people,
      tags,
      syncStatus: 'synced',
    });

    const savedTx = await manager.save(TransactionEntity, tx);

    if (splitSourcesData.length > 0) {
      await manager.delete(TransactionSplitSourceEntity, { transactionId: savedTx.id });
      const splitEntities = splitSourcesData.map((s: { accountId: string; amount: number }) =>
        manager.create(TransactionSplitSourceEntity, {
          transactionId: savedTx.id,
          accountId: s.accountId,
          amount: s.amount,
        }),
      );
      await manager.save(TransactionSplitSourceEntity, splitEntities);
    }

    if (attachmentsData.length > 0) {
      await manager.delete(AttachmentEntity, { transactionId: savedTx.id });
      const attachmentEntities = attachmentsData.map((a: { fileUrl: string; type?: string }) =>
        manager.create(AttachmentEntity, {
          transactionId: savedTx.id,
          fileUrl: a.fileUrl,
          type: a.type ?? 'receipt',
          syncStatus: 'synced',
        }),
      );
      await manager.save(AttachmentEntity, attachmentEntities);
    }

    return savedTx;
  }

  /**
   * Processes pushed changes from client within an isolated database transaction.
   */
  async push(profileId: string, dto: SyncPushDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let processedCount = 0;

    try {
      const { changes } = dto;

      if (changes.accounts && changes.accounts.length > 0) {
        for (const item of changes.accounts) {
          await this.validateAndSaveEntity(queryRunner.manager, AccountEntity, item, profileId);
          processedCount++;
        }
      }

      if (changes.people && changes.people.length > 0) {
        for (const item of changes.people) {
          await this.validateAndSaveEntity(queryRunner.manager, PersonEntity, item, profileId);
          processedCount++;
        }
      }

      if (changes.funds && changes.funds.length > 0) {
        for (const item of changes.funds) {
          await this.validateAndSaveEntity(queryRunner.manager, FundEntity, item, profileId);
          processedCount++;
        }
      }

      if (changes.collections && changes.collections.length > 0) {
        for (const item of changes.collections) {
          await this.validateAndSaveEntity(queryRunner.manager, CollectionEntity, item, profileId);
          processedCount++;
        }
      }

      if (changes.places && changes.places.length > 0) {
        for (const item of changes.places) {
          await this.validateAndSaveEntity(queryRunner.manager, PlaceEntity, item, profileId);
          processedCount++;
        }
      }

      if (changes.templates && changes.templates.length > 0) {
        for (const item of changes.templates) {
          await this.validateAndSaveEntity(queryRunner.manager, TemplateEntity, item, profileId);
          processedCount++;
        }
      }

      if (changes.transactions && changes.transactions.length > 0) {
        const baseTransactions = changes.transactions.filter((t) => !t.reversesTransactionId);
        const reversalTransactions = changes.transactions.filter((t) => !!t.reversesTransactionId);

        for (const item of baseTransactions) {
          await this.validateTransactionForeignKeys(queryRunner.manager, item, profileId);
          if (item.amount !== undefined && typeof item.currency === 'string') {
            item.amount = this.currencyService.round(Number(item.amount), item.currency);
          }
          await this.saveTransactionWithRelations(queryRunner.manager, item, profileId);
          processedCount++;
        }

        for (const item of reversalTransactions) {
          await this.validateTransactionForeignKeys(queryRunner.manager, item, profileId);
          if (item.amount !== undefined && typeof item.currency === 'string') {
            item.amount = this.currencyService.round(Number(item.amount), item.currency);
          }
          await this.saveTransactionWithRelations(queryRunner.manager, item, profileId);

          // Reversal state propagation: mark original transaction as isReversed = true
          if (item.reversesTransactionId && typeof item.reversesTransactionId === 'string') {
            const original = await queryRunner.manager.findOne(TransactionEntity, {
              where: { id: item.reversesTransactionId, profileId },
            });
            if (original) {
              original.isReversed = true;
              await queryRunner.manager.save(TransactionEntity, original);
            }
          }
          processedCount++;
        }

        const affectedAccountIds = new Set(
          changes.transactions.map((t) => t.accountId as string).filter(Boolean),
        );

        for (const accountId of affectedAccountIds) {
          const currentBalance = await this.ledgerService.getAccountBalance(
            profileId,
            accountId,
            queryRunner.manager,
          );

          if (currentBalance < 0) {
            throw new BadRequestException(
              `Sync rejected: Batch results in negative balance for account ${accountId}. Deficit: ${currentBalance}`,
            );
          }
        }
      }

      await queryRunner.commitTransaction();

      return {
        success: true,
        processedCount,
        syncedAt: Math.floor(Date.now() / 1000),
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      if (error instanceof ForbiddenException || error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Failed to process sync push transaction: ${(error as Error).message}`,
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Pulls changes since specified timestamp for active profile.
   * Includes soft-deleted entities (withDeleted: true) for tombstone propagation.
   */
  async pull(profileId: string, dto: SyncPullDto) {
    let whereCondition: Record<string, unknown> = { profileId };

    if (dto.sinceTimestamp !== undefined && dto.sinceTimestamp !== null) {
      // Handles both epoch seconds and epoch milliseconds
      const timestampMs =
        dto.sinceTimestamp > 1e11 ? dto.sinceTimestamp : dto.sinceTimestamp * 1000;
      const sinceDate = new Date(timestampMs);
      whereCondition = {
        profileId,
        updatedAt: MoreThanOrEqual(sinceDate),
      };
    }

    const [accounts, transactions, people, funds, collections, places, templates] =
      await Promise.all([
        this.accountRepository.find({ where: whereCondition, withDeleted: true }),
        this.transactionRepository.find({
          where: whereCondition,
          relations: {
            splitSources: true,
            people: true,
            tags: true,
            attachments: true,
          },
          withDeleted: true,
        }),
        this.personRepository.find({ where: whereCondition, withDeleted: true }),
        this.fundRepository.find({ where: whereCondition, withDeleted: true }),
        this.collectionRepository.find({ where: whereCondition, withDeleted: true }),
        this.placeRepository.find({ where: whereCondition, withDeleted: true }),
        this.templateRepository.find({ where: whereCondition, withDeleted: true }),
      ]);

    return {
      syncedAt: Math.floor(Date.now() / 1000),
      changes: {
        accounts,
        transactions,
        people,
        funds,
        collections,
        places,
        templates,
      },
    };
  }
}
