import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThanOrEqual, Repository } from 'typeorm';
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
  ) {}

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
          const entity = queryRunner.manager.create(AccountEntity, {
            ...item,
            profileId,
            syncStatus: 'synced',
          });
          await queryRunner.manager.save(AccountEntity, entity);
          processedCount++;
        }
      }

      if (changes.people && changes.people.length > 0) {
        for (const item of changes.people) {
          const entity = queryRunner.manager.create(PersonEntity, {
            ...item,
            profileId,
            syncStatus: 'synced',
          });
          await queryRunner.manager.save(PersonEntity, entity);
          processedCount++;
        }
      }

      if (changes.funds && changes.funds.length > 0) {
        for (const item of changes.funds) {
          const entity = queryRunner.manager.create(FundEntity, {
            ...item,
            profileId,
            syncStatus: 'synced',
          });
          await queryRunner.manager.save(FundEntity, entity);
          processedCount++;
        }
      }

      if (changes.collections && changes.collections.length > 0) {
        for (const item of changes.collections) {
          const entity = queryRunner.manager.create(CollectionEntity, {
            ...item,
            profileId,
            syncStatus: 'synced',
          });
          await queryRunner.manager.save(CollectionEntity, entity);
          processedCount++;
        }
      }

      if (changes.places && changes.places.length > 0) {
        for (const item of changes.places) {
          const entity = queryRunner.manager.create(PlaceEntity, {
            ...item,
            profileId,
            syncStatus: 'synced',
          });
          await queryRunner.manager.save(PlaceEntity, entity);
          processedCount++;
        }
      }

      if (changes.templates && changes.templates.length > 0) {
        for (const item of changes.templates) {
          const entity = queryRunner.manager.create(TemplateEntity, {
            ...item,
            profileId,
            syncStatus: 'synced',
          });
          await queryRunner.manager.save(TemplateEntity, entity);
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
      throw new InternalServerErrorException(
        `Failed to process sync push transaction: ${(error as Error).message}`,
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Pulls changes since specified timestamp for active profile.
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
        this.accountRepository.find({ where: whereCondition }),
        this.transactionRepository.find({ where: whereCondition }),
        this.personRepository.find({ where: whereCondition }),
        this.fundRepository.find({ where: whereCondition }),
        this.collectionRepository.find({ where: whereCondition }),
        this.placeRepository.find({ where: whereCondition }),
        this.templateRepository.find({ where: whereCondition }),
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
