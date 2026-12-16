import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { generateSlug } from '../../../common/utils/slug.util';
import { CategoryEntity } from '../../../database/entities/category.entity';
import { CategoryShareEntity } from '../../../database/entities/category-share.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { ShareEntityDto } from '../dto/share-entity.dto';

/** Shares a category with other profiles and lists who it is shared with. */
@Injectable()
export class CategorySharingService {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(CategoryShareEntity)
    private readonly categoryShareRepository: Repository<CategoryShareEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
  ) {}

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
      const targetSlug = generateSlug(category.name, targetProfile.id);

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
}
