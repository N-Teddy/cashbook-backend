import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  EntityTarget,
  MoreThanOrEqual,
  ObjectLiteral,
  Repository,
} from 'typeorm';
import {
  AccountEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  TemplateEntity,
  TransactionEntity,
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

        // Security check, pessimistic locking, and balance validation per-transaction
        const allTransactions = [...baseTransactions, ...reversalTransactions];
        for (const item of allTransactions) {
          const accountId = item.accountId as string | undefined;
          const fundId = item.fundId as string | undefined;
          const collectionId = item.collectionId as string | undefined;
          const placeId = item.placeId as string | undefined;

          // Verify account belongs to profile
          if (accountId) {
            const acc = await queryRunner.manager.findOne(AccountEntity, {
              where: { id: accountId, profileId },
              lock: { mode: 'pessimistic_write' },
            });
            if (!acc)
              throw new BadRequestException(
                `Account ${accountId} not found in profile ${profileId}`,
              );
          }

          // Verify fund belongs to profile
          if (fundId) {
            const fund = await queryRunner.manager.findOne(FundEntity, {
              where: { id: fundId, profileId },
            });
            if (!fund)
              throw new BadRequestException(`Fund ${fundId} not found in profile ${profileId}`);
          }

          // Verify collection belongs to profile
          if (collectionId) {
            const collection = await queryRunner.manager.findOne(CollectionEntity, {
              where: { id: collectionId, profileId },
            });
            if (!collection)
              throw new BadRequestException(
                `Collection ${collectionId} not found in profile ${profileId}`,
              );
          }

          // Verify place belongs to profile
          if (placeId) {
            const place = await queryRunner.manager.findOne(PlaceEntity, {
              where: { id: placeId, profileId },
            });
            if (!place)
              throw new BadRequestException(`Place ${placeId} not found in profile ${profileId}`);
          }

          // Before checking the balance, temporarily save this transaction
          // so that the next ledger calculation accounts for it if it's part of a batch
          const entity = queryRunner.manager.create(TransactionEntity, {
            ...item,
            profileId,
            syncStatus: 'synced',
          });
          await queryRunner.manager.save(TransactionEntity, entity);
          processedCount++;
        }

        // Now that the whole batch is tentatively saved within the active transaction,
        // we can safely check that no accounts dropped below zero balance.
        // We do this by aggregating the unique accounts affected and checking them.
        const affectedAccountIds = new Set(
          allTransactions.map((t) => t.accountId as string).filter(Boolean),
        );
        for (const item of baseTransactions) {
          if (item.amount !== undefined && typeof item.currency === 'string') {
            item.amount = this.currencyService.round(Number(item.amount), item.currency);
          }
          await this.validateAndSaveEntity(queryRunner.manager, TransactionEntity, item, profileId);
          processedCount++;
        }

        for (const item of reversalTransactions) {
          if (item.amount !== undefined && typeof item.currency === 'string') {
            item.amount = this.currencyService.round(Number(item.amount), item.currency);
          }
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
      if (error instanceof ForbiddenException) {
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
        this.transactionRepository.find({ where: whereCondition, withDeleted: true }),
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
