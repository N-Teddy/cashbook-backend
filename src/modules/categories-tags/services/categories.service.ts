import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { CategoryPurpose } from '../../../common/enums/category-purpose.enum';
import { CategoryType } from '../../../common/enums/category-type.enum';
import {
  BadRequestAppException,
  ConflictAppException,
  ForbiddenAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { generateSlug } from '../../../common/utils/slug.util';
import { CategoryEntity } from '../../../database/entities/category.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { CreateCategoryDto } from '../dto/create-category.dto';
import { QueryCategoriesDto } from '../dto/query-categories.dto';
import { UpdateCategoryDto } from '../dto/update-category.dto';
import { readHidden, setHidden } from '../hidden-labels.util';

/** A category as the profile sees it: how much it is used and whether this profile hid it. */
export type CategoryView = CategoryEntity & {
  transactionCount: number;
  lastUsedAt: Date | null;
  hidden: boolean;
};

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
  ) {}

  /**
   * Retrieves categories accessible by the active profile:
   * 1. System defaults (profileId IS NULL)
   * 2. Custom categories owned by active profile (profileId = :profileId)
   * 3. Custom categories shared with active profile via category_shares
   */
  async findAll(profileId: string, query: QueryCategoriesDto): Promise<CategoryView[]> {
    const qb = this.categoryRepository
      .createQueryBuilder('category')
      .where('(category.profile_id IS NULL OR category.profile_id = :profileId)', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('category.archived_at IS NULL');
    }

    if (query.type) {
      qb.andWhere('category.type = :type', { type: query.type });
    }

    qb.orderBy('category.name', 'ASC');

    const [categories, usage, hidden] = await Promise.all([
      qb.getMany(),
      // Same rows the delete guard counts, so "unused" always means "can be deleted".
      this.categoryRepository.query(
        `SELECT category_slug AS slug, COUNT(*)::int AS count, MAX(date) AS last
           FROM transactions
          WHERE profile_id = $1 AND category_slug IS NOT NULL
          GROUP BY category_slug`,
        [profileId],
      ) as Promise<{ slug: string; count: number; last: Date }[]>,
      readHidden(this.profileRepository, profileId, 'hiddenCategorySlugs'),
    ]);
    const used = new Map(usage.map((u) => [u.slug, u]));
    return categories.map((category) =>
      Object.assign(category, {
        transactionCount: used.get(category.slug)?.count ?? 0,
        lastUsedAt: used.get(category.slug)?.last ?? null,
        hidden: hidden.includes(category.slug),
      }),
    );
  }

  /** Hide or show a default category in this profile; other profiles keep seeing it. */
  async setHidden(profileId: string, slug: string, hidden: boolean): Promise<CategoryEntity> {
    const category = await this.findBySlug(profileId, slug);
    if (category.profileId) {
      throw new BadRequestAppException(ErrorCode.CATEGORY_NOT_DEFAULT);
    }
    await setHidden(this.profileRepository, profileId, 'hiddenCategorySlugs', slug, hidden);
    return Object.assign(category, { hidden });
  }

  /**
   * Finds a category by slug and verifies active profile accessibility.
   */
  async findBySlug(profileId: string, slug: string): Promise<CategoryEntity> {
    const category = await this.categoryRepository.findOne({
      where: { slug },
    });

    if (!category) {
      throw new NotFoundAppException(ErrorCode.CATEGORY_NOT_FOUND);
    }

    // Accessible if system default (profileId is null) or owned by active profile
    if (!category.profileId || category.profileId === profileId) {
      return category;
    }

    throw new NotFoundAppException(ErrorCode.CATEGORY_NOT_FOUND);
  }

  /**
   * Creates a new custom category for active profile space.
   */
  async create(profileId: string, dto: CreateCategoryDto): Promise<CategoryEntity> {
    const slug = generateSlug(dto.name, profileId);

    const existing = await this.categoryRepository.findOne({
      where: { slug },
      withDeleted: true,
    });

    if (existing) {
      if (existing.deletedAt) {
        // Restore soft-deleted custom category if recreating
        existing.deletedAt = null;
        existing.name = dto.name;
        existing.type = dto.type ?? CategoryType.OPTIONAL;
        existing.purpose = dto.purpose ?? CategoryPurpose.EXPENSE;
        existing.icon = dto.icon ?? null;
        existing.color = dto.color ?? null;
        existing.archivedAt = null;
        return this.categoryRepository.save(existing);
      }
      throw new ConflictAppException(ErrorCode.CATEGORY_ALREADY_EXISTS, { name: dto.name });
    }

    const category = this.categoryRepository.create({
      slug,
      profileId,
      name: dto.name,
      type: dto.type ?? CategoryType.OPTIONAL,
      purpose: dto.purpose ?? CategoryPurpose.EXPENSE,
      icon: dto.icon ?? null,
      color: dto.color ?? null,
      syncStatus: 'synced',
    });

    return this.categoryRepository.save(category);
  }

  /**
   * Updates custom category details. Preserves immutable slug.
   * System defaults are read-only.
   */
  async update(profileId: string, slug: string, dto: UpdateCategoryDto): Promise<CategoryEntity> {
    const category = await this.findOwnedOrThrow(profileId, slug);

    if (dto.name !== undefined) category.name = dto.name;
    if (dto.type !== undefined) category.type = dto.type;
    if (dto.purpose !== undefined) category.purpose = dto.purpose;
    if (dto.icon !== undefined) category.icon = dto.icon;
    if (dto.color !== undefined) category.color = dto.color;

    return this.categoryRepository.save(category);
  }

  /**
   * Archives a custom category. Hidden from pickers but preserved for historical transactions.
   */
  async archive(profileId: string, slug: string): Promise<CategoryEntity> {
    const category = await this.findOwnedOrThrow(profileId, slug);

    category.archivedAt = new Date();
    return this.categoryRepository.save(category);
  }

  /**
   * Unarchives a custom category.
   */
  async unarchive(profileId: string, slug: string): Promise<CategoryEntity> {
    const category = await this.findOwnedOrThrow(profileId, slug);

    category.archivedAt = null;
    return this.categoryRepository.save(category);
  }

  /**
   * Soft deletes a custom category.
   */
  async delete(profileId: string, slug: string): Promise<void> {
    const category = await this.findOwnedOrThrow(profileId, slug);

    // Archived/reversed rows count too: deleting would orphan their history.
    const used = await this.categoryRepository.query(
      'SELECT 1 FROM transactions WHERE category_slug = $1 LIMIT 1',
      [slug],
    );
    if (used.length > 0) {
      throw new BadRequestAppException(ErrorCode.CATEGORY_IN_USE, { name: category.name });
    }

    await this.categoryRepository.softDelete(slug);
  }

  /** Loads a category the active profile owns, or throws the same 404/403 every write endpoint used before. */
  private async findOwnedOrThrow(profileId: string, slug: string): Promise<CategoryEntity> {
    const category = await this.categoryRepository.findOne({ where: { slug } });
    if (!category) {
      throw new NotFoundAppException(ErrorCode.CATEGORY_NOT_FOUND);
    }
    if (!category.profileId) {
      throw new ForbiddenAppException(ErrorCode.CATEGORY_SYSTEM_READ_ONLY);
    }
    if (category.profileId !== profileId) {
      throw new ForbiddenAppException(ErrorCode.CATEGORY_NOT_OWNED);
    }
    return category;
  }
}
