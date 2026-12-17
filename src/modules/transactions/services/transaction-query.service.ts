import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { NotFoundAppException } from '../../../common/exceptions/app.exception';
import { applyPagination } from '../../../common/utils/pagination.util';
import { endDateExclusive } from '../../../common/utils/time.util';
import { TransactionEntity } from '../../../database/entities';
import { QueryTransactionsDto } from '../dto';

/** Reads transactions: filtered lists and single records with their relations. */
@Injectable()
export class TransactionQueryService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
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

    // Filters on to-many relations use EXISTS so the selected relation lists stay complete.
    if (query.accountId) {
      qb.andWhere(
        `(transaction.account_id = :accountId OR EXISTS (SELECT 1 FROM transaction_split_sources fs
          WHERE fs.transaction_id = transaction.id AND fs.account_id = :accountId))`,
        { accountId: query.accountId },
      );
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
      qb.andWhere(
        `EXISTS (SELECT 1 FROM transaction_tags ft
          WHERE ft.transaction_id = transaction.id AND ft.tag_slug = :tagSlug)`,
        { tagSlug: query.tagSlug },
      );
    }

    if (query.personId) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM transaction_people fp
          WHERE fp.transaction_id = transaction.id AND fp.person_id = :personId)`,
        { personId: query.personId },
      );
    }

    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(transaction.description) LIKE :search OR LOWER(category.name) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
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
      qb.andWhere('transaction.date < :endDate', {
        endDate: endDateExclusive(query.endDate),
      });
    }

    if (query.isReversed !== undefined) {
      qb.andWhere('transaction.is_reversed = :isReversed', {
        isReversed: query.isReversed,
      });
    }

    qb.orderBy('transaction.date', 'DESC').addOrderBy('transaction.createdAt', 'DESC');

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
  async findOne(
    profileId: string,
    id: string,
    manager?: EntityManager,
  ): Promise<TransactionEntity> {
    const repo = manager ? manager.getRepository(TransactionEntity) : this.transactionRepository;
    const transaction = await repo.findOne({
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
      throw new NotFoundAppException(ErrorCode.TRANSACTION_NOT_FOUND);
    }

    return transaction;
  }
}
