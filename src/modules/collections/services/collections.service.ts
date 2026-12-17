import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { CollectionStatus } from '../../../common/enums/collection-status.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { CollectionEntity } from '../../../database/entities/collection.entity';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { CreateCollectionDto } from '../dto/create-collection.dto';
import { QueryCollectionsDto } from '../dto/query-collections.dto';
import { UpdateCollectionDto } from '../dto/update-collection.dto';

function assertDateOrder(start?: string | Date | null, end?: string | Date | null): void {
  if (start && end && new Date(start) > new Date(end)) {
    throw new BadRequestAppException(ErrorCode.COLLECTION_END_BEFORE_START);
  }
}

@Injectable()
export class CollectionsService {
  constructor(
    @InjectRepository(CollectionEntity)
    private readonly collectionRepository: Repository<CollectionEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
  ) {}

  /**
   * Retrieves collections for the active profile with optional filtering.
   */
  async findAll(profileId: string, query: QueryCollectionsDto): Promise<CollectionEntity[]> {
    const qb = this.collectionRepository
      .createQueryBuilder('collection')
      .where('collection.profile_id = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('collection.archived_at IS NULL');
    }

    if (query.status) {
      qb.andWhere('collection.status = :status', { status: query.status });
    }

    if (query.isFocus !== undefined) {
      qb.andWhere('collection.is_focus = :isFocus', { isFocus: query.isFocus });
    }

    if (query.search) {
      qb.andWhere('(collection.name ILIKE :search OR collection.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    qb.orderBy('collection.is_focus', 'DESC').addOrderBy('collection.name', 'ASC');

    return qb.getMany();
  }

  /**
   * Returns the currently designated Active Focus Collection for the active profile, if any.
   */
  async findActiveFocus(profileId: string): Promise<CollectionEntity | null> {
    return this.collectionRepository.findOne({
      where: { profileId, isFocus: true, archivedAt: IsNull() },
    });
  }

  /**
   * Finds a specific collection by ID and verifies profile ownership.
   */
  async findOne(profileId: string, id: string): Promise<CollectionEntity> {
    const collection = await this.collectionRepository.findOne({
      where: { id, profileId },
    });

    if (!collection) {
      throw new NotFoundAppException(ErrorCode.COLLECTION_NOT_FOUND);
    }

    return collection;
  }

  /**
   * Creates a new collection.
   * Business Rules:
   * 1. Single Active Focus Constraint: If isFocus is true, auto-clears focus on previous active focus collection.
   */
  async create(profileId: string, dto: CreateCollectionDto): Promise<CollectionEntity> {
    return this.collectionRepository.manager.transaction(async (manager) => {
      const isFocus = dto.isFocus ?? false;

      if (isFocus) {
        await manager.update(CollectionEntity, { profileId, isFocus: true }, { isFocus: false });
      }

      assertDateOrder(dto.startDate, dto.endDate);
      const collection = manager.create(CollectionEntity, {
        profileId,
        name: dto.name,
        description: dto.description ?? null,
        image: dto.image ?? null,
        color: dto.color ?? null,
        status: dto.status ?? CollectionStatus.ACTIVE,
        isFocus,
        startDate: dto.startDate ?? null,
        endDate: dto.endDate ?? null,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      return manager.save(collection);
    });
  }

  /**
   * Updates collection details.
   * Business Rules:
   * 1. Single Active Focus Constraint: If isFocus is set to true, auto-swaps previous active focus collection.
   */
  async update(profileId: string, id: string, dto: UpdateCollectionDto): Promise<CollectionEntity> {
    return this.collectionRepository.manager.transaction(async (manager) => {
      const collection = await manager.findOne(CollectionEntity, {
        where: { id, profileId },
      });

      if (!collection) {
        throw new NotFoundAppException(ErrorCode.COLLECTION_NOT_FOUND);
      }

      if (dto.isFocus && !collection.isFocus) {
        if (collection.archivedAt) {
          throw new BadRequestAppException(ErrorCode.COLLECTION_ARCHIVED_CANNOT_FOCUS);
        }
        await manager.update(CollectionEntity, { profileId, isFocus: true }, { isFocus: false });
        collection.isFocus = true;
      } else if (dto.isFocus === false) {
        collection.isFocus = false;
      }

      if (dto.name !== undefined) collection.name = dto.name;
      if (dto.description !== undefined) collection.description = dto.description;
      if (dto.image !== undefined) collection.image = dto.image;
      if (dto.color !== undefined) collection.color = dto.color;
      if (dto.status !== undefined) collection.status = dto.status;
      if (dto.startDate !== undefined) collection.startDate = dto.startDate;
      if (dto.endDate !== undefined) collection.endDate = dto.endDate;
      assertDateOrder(collection.startDate, collection.endDate);

      return manager.save(collection);
    });
  }

  /**
   * Sets a collection as the Active Focus Collection for the profile space.
   */
  async setFocus(profileId: string, id: string): Promise<CollectionEntity> {
    return this.collectionRepository.manager.transaction(async (manager) => {
      // Serialize default/focus switches per profile; without it concurrent calls each clear, then each set.
      await manager.query('SELECT 1 FROM profiles WHERE id = $1 FOR UPDATE', [profileId]);
      const collection = await manager.findOne(CollectionEntity, {
        where: { id, profileId },
      });

      if (!collection) {
        throw new NotFoundAppException(ErrorCode.COLLECTION_NOT_FOUND);
      }

      if (collection.archivedAt) {
        throw new BadRequestAppException(ErrorCode.COLLECTION_ARCHIVED_CANNOT_FOCUS);
      }

      if (!collection.isFocus) {
        await manager.update(CollectionEntity, { profileId, isFocus: true }, { isFocus: false });
        collection.isFocus = true;
        await manager.save(collection);
      }

      return collection;
    });
  }

  /**
   * Unsets focus state for a collection.
   */
  async unsetFocus(profileId: string, id: string): Promise<CollectionEntity> {
    const collection = await this.findOne(profileId, id);

    if (collection.isFocus) {
      collection.isFocus = false;
      await this.collectionRepository.save(collection);
    }

    return collection;
  }

  /**
   * Archives a collection.
   * Business Rules:
   * 1. Focus Mode: If the collection was currently set as Active Focus, focus state is automatically cleared.
   */
  async archive(profileId: string, id: string): Promise<CollectionEntity> {
    const collection = await this.findOne(profileId, id);

    collection.archivedAt = new Date();
    if (collection.isFocus) {
      collection.isFocus = false;
    }

    return this.collectionRepository.save(collection);
  }

  /**
   * Unarchives a collection.
   */
  async unarchive(profileId: string, id: string): Promise<CollectionEntity> {
    const collection = await this.findOne(profileId, id);

    collection.archivedAt = null;
    return this.collectionRepository.save(collection);
  }

  /**
   * Soft deletes a collection.
   * Business Rule 4 / UC-505: Deletion is only permitted if zero transactions reference the collection.
   */
  async delete(profileId: string, id: string): Promise<void> {
    const collection = await this.findOne(profileId, id);

    const txCount = await this.transactionRepository.count({
      where: { collectionId: id, profileId },
    });

    if (txCount > 0) {
      throw new BadRequestAppException(ErrorCode.COLLECTION_HAS_TRANSACTIONS);
    }

    if (collection.isFocus) {
      collection.isFocus = false;
      await this.collectionRepository.save(collection);
    }

    await this.collectionRepository.softDelete(id);
  }
}
