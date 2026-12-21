import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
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

  /** The profile's rows matching the query filters. The caller joins `category` (search reads it). */
  private applyFilters(
    qb: SelectQueryBuilder<TransactionEntity>,
    profileId: string,
    query: QueryTransactionsDto,
  ): SelectQueryBuilder<TransactionEntity> {
    qb.where('transaction.profile_id = :profileId', { profileId });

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

    if (query.templateId) {
      qb.andWhere('transaction.template_id = :templateId', { templateId: query.templateId });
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
        `(LOWER(transaction.description) LIKE :search OR LOWER(category.name) LIKE :search
          OR EXISTS (SELECT 1 FROM accounts sa
            WHERE sa.id = transaction.account_id AND LOWER(sa.name) LIKE :search))`,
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

    // Every listed tag must be on the entry.
    (query.tagSlugs ?? []).forEach((slug, i) => {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM transaction_tags ft${i}
          WHERE ft${i}.transaction_id = transaction.id AND ft${i}.tag_slug = :tagSlug${i})`,
        { [`tagSlug${i}`]: slug },
      );
    });

    // Only income and expenses can carry a category; transfer legs are income rows with a link.
    if (query.uncategorized) {
      qb.andWhere(
        `transaction.category_slug IS NULL AND transaction.type IN (:...plainTypes)
          AND transaction.linked_transaction_id IS NULL`,
        { plainTypes: [TransactionType.INCOME, TransactionType.EXPENSE] },
      );
    }

    if (query.untagged) {
      qb.andWhere(
        'NOT EXISTS (SELECT 1 FROM transaction_tags nt WHERE nt.transaction_id = transaction.id)',
      );
    }

    return qb;
  }

  /**
   * Retrieves transactions for the active profile with filtering and pagination.
   */
  async findAll(profileId: string, query: QueryTransactionsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.applyFilters(
      this.transactionRepository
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
        .leftJoinAndSelect('transaction.tags', 'tags'),
      profileId,
      query,
    );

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
   * Count and totals of the entries matching the same filters as the list. Income and expenses
   * count only when they stand: not reversed, not a reversal, not a transfer leg.
   */
  async summary(
    profileId: string,
    query: QueryTransactionsDto,
  ): Promise<{ count: number; income: number; expense: number }> {
    const standing = `transaction.is_reversed = false AND transaction.reverses_transaction_id IS NULL
      AND transaction.linked_transaction_id IS NULL`;
    const row = await this.applyFilters(
      this.transactionRepository
        .createQueryBuilder('transaction')
        .leftJoin('transaction.category', 'category'),
      profileId,
      query,
    )
      .select('COUNT(*)::int', 'count')
      .addSelect(
        `COALESCE(SUM(transaction.amount) FILTER (WHERE transaction.type = :income AND ${standing}), 0)`,
        'income',
      )
      .addSelect(
        `COALESCE(SUM(transaction.amount) FILTER (WHERE transaction.type = :expense AND ${standing}), 0)`,
        'expense',
      )
      .setParameters({ income: TransactionType.INCOME, expense: TransactionType.EXPENSE })
      .getRawOne<{ count: number; income: string; expense: string }>();
    return {
      count: row?.count ?? 0,
      income: Number(row?.income ?? 0),
      expense: Number(row?.expense ?? 0),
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
