import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CategoryEntity } from '../../database/entities/category.entity';
import { CategoryShareEntity } from '../../database/entities/category-share.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { QueryCategoriesDto } from './dto/query-categories.dto';
import { ShareEntityDto } from './dto/share-entity.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(CategoryShareEntity)
    private readonly categoryShareRepository: Repository<CategoryShareEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
  ) {}

  /**
   * Generates a unique, deterministic slug for a user custom category.
   * System default slugs are simple strings (e.g., 'food').
   * Custom categories use slugified name concatenated with active profile ID.
   */
  private generateSlug(name: string, profileId: string): string {
    const baseSlug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const cleanBase = baseSlug || 'category';
    return `${cleanBase}_${profileId}`;
  }

  /**
   * Retrieves categories accessible by the active profile:
   * 1. System defaults (profileId IS NULL)
   * 2. Custom categories owned by active profile (profileId = :profileId)
   * 3. Custom categories shared with active profile via category_shares
   */
  async findAll(profileId: string, query: QueryCategoriesDto): Promise<CategoryEntity[]> {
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

    return qb.getMany();
  }

  /**
   * Finds a category by slug and verifies active profile accessibility.
   */
  async findBySlug(profileId: string, slug: string): Promise<CategoryEntity> {
    const category = await this.categoryRepository.findOne({
      where: { slug },
    });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    // Accessible if system default (profileId is null) or owned by active profile
    if (!category.profileId || category.profileId === profileId) {
      return category;
    }

    throw new NotFoundException(`Category with slug '${slug}' not found`);
  }

  /**
   * Creates a new custom category for active profile space.
   */
  async create(profileId: string, dto: CreateCategoryDto): Promise<CategoryEntity> {
    const slug = this.generateSlug(dto.name, profileId);

    const existing = await this.categoryRepository.findOne({
      where: { slug },
      withDeleted: true,
    });

    if (existing) {
      if (existing.deletedAt) {
        // Restore soft-deleted custom category if recreating
        existing.deletedAt = null;
        existing.name = dto.name;
        existing.type = dto.type;
        existing.icon = dto.icon ?? null;
        existing.color = dto.color ?? null;
        existing.archivedAt = null;
        return this.categoryRepository.save(existing);
      }
      throw new ConflictException(
        `Category with name '${dto.name}' already exists in your profile`,
      );
    }

    const category = this.categoryRepository.create({
      slug,
      profileId,
      name: dto.name,
      type: dto.type,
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
    const category = await this.categoryRepository.findOne({ where: { slug } });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    if (!category.profileId) {
      throw new ForbiddenException(
        'System default categories are read-only and cannot be modified',
      );
    }

    if (category.profileId !== profileId) {
      throw new ForbiddenException('You can only modify categories owned by your active profile');
    }

    if (dto.name !== undefined) category.name = dto.name;
    if (dto.type !== undefined) category.type = dto.type;
    if (dto.icon !== undefined) category.icon = dto.icon;
    if (dto.color !== undefined) category.color = dto.color;

    return this.categoryRepository.save(category);
  }

  /**
   * Shares a custom category with target profiles by cloning the category into target profile spaces.
   * Once shared, access cannot be revoked and target profiles own their copy independently.
   */
  async share(
    userId: string,
    ownerProfileId: string,
    slug: string,
    dto: ShareEntityDto,
  ): Promise<CategoryShareEntity[]> {
    const category = await this.categoryRepository.findOne({ where: { slug } });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    if (!category.profileId) {
      throw new BadRequestException(
        'System default categories are global and cannot be explicitly shared',
      );
    }

    if (category.profileId !== ownerProfileId) {
      throw new ForbiddenException(
        'You can only manage sharing settings for categories owned by your active profile',
      );
    }

    // Filter target profiles: must belong to the user and not be the owner profile itself
    const targetIds = dto.targetProfileIds.filter((id) => id !== ownerProfileId);
    if (targetIds.length === 0) {
      throw new BadRequestException(
        'Target profiles must be valid profiles distinct from the active profile',
      );
    }

    const validProfiles = await this.profileRepository.find({
      where: { id: In(targetIds), userId },
    });

    if (validProfiles.length !== targetIds.length) {
      throw new BadRequestException(
        'One or more target profile IDs are invalid or do not belong to your user account',
      );
    }

    const sharesToCreate: CategoryShareEntity[] = [];
    for (const targetProfile of validProfiles) {
      const targetSlug = this.generateSlug(category.name, targetProfile.id);

      // Clone category into target profile space if it does not already exist
      const existingTargetCategory = await this.categoryRepository.findOne({
        where: { slug: targetSlug },
        withDeleted: true,
      });

      if (!existingTargetCategory) {
        const clonedCategory = this.categoryRepository.create({
          slug: targetSlug,
          profileId: targetProfile.id,
          name: category.name,
          type: category.type,
          icon: category.icon,
          color: category.color,
          syncStatus: 'synced',
        });
        await this.categoryRepository.save(clonedCategory);
      } else if (existingTargetCategory.deletedAt) {
        existingTargetCategory.deletedAt = null;
        existingTargetCategory.archivedAt = null;
        existingTargetCategory.name = category.name;
        existingTargetCategory.type = category.type;
        existingTargetCategory.icon = category.icon;
        existingTargetCategory.color = category.color;
        await this.categoryRepository.save(existingTargetCategory);
      }

      const existingShare = await this.categoryShareRepository.findOne({
        where: { categorySlug: slug, targetProfileId: targetProfile.id },
      });

      if (!existingShare) {
        const share = this.categoryShareRepository.create({
          categorySlug: slug,
          targetProfileId: targetProfile.id,
        });
        sharesToCreate.push(share);
      }
    }

    if (sharesToCreate.length > 0) {
      await this.categoryShareRepository.save(sharesToCreate);
    }

    return this.getShares(userId, ownerProfileId, slug);
  }

  /**
   * Lists all profile shares for a specific category owned by active profile.
   */
  async getShares(
    _userId: string,
    ownerProfileId: string,
    slug: string,
  ): Promise<CategoryShareEntity[]> {
    const category = await this.categoryRepository.findOne({ where: { slug } });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    if (category.profileId !== ownerProfileId) {
      throw new ForbiddenException(
        'You can only view sharing details for categories owned by your active profile',
      );
    }

    return this.categoryShareRepository.find({
      where: { categorySlug: slug },
      relations: { targetProfile: true },
    });
  }

  /**
   * Archives a custom category. Hidden from pickers but preserved for historical transactions.
   */
  async archive(profileId: string, slug: string): Promise<CategoryEntity> {
    const category = await this.categoryRepository.findOne({ where: { slug } });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    if (!category.profileId) {
      throw new ForbiddenException('System default categories cannot be archived');
    }

    if (category.profileId !== profileId) {
      throw new ForbiddenException('You can only archive categories owned by your active profile');
    }

    category.archivedAt = new Date();
    return this.categoryRepository.save(category);
  }

  /**
   * Unarchives a custom category.
   */
  async unarchive(profileId: string, slug: string): Promise<CategoryEntity> {
    const category = await this.categoryRepository.findOne({ where: { slug } });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    if (!category.profileId) {
      throw new ForbiddenException('System default categories cannot be unarchived');
    }

    if (category.profileId !== profileId) {
      throw new ForbiddenException(
        'You can only unarchive categories owned by your active profile',
      );
    }

    category.archivedAt = null;
    return this.categoryRepository.save(category);
  }

  /**
   * Soft deletes a custom category.
   */
  async delete(profileId: string, slug: string): Promise<{ message: string }> {
    const category = await this.categoryRepository.findOne({ where: { slug } });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    if (!category.profileId) {
      throw new ForbiddenException('System default categories cannot be deleted');
    }

    if (category.profileId !== profileId) {
      throw new ForbiddenException('You can only delete categories owned by your active profile');
    }

    await this.categoryRepository.softDelete(slug);
    return { message: 'Category deleted successfully' };
  }
}
