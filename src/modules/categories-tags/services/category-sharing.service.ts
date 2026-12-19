import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import {
  BadRequestAppException,
  ForbiddenAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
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
      throw new NotFoundAppException(ErrorCode.CATEGORY_NOT_FOUND);
    }

    if (!category.profileId) {
      throw new BadRequestAppException(ErrorCode.CATEGORY_SYSTEM_NOT_SHAREABLE);
    }

    if (category.profileId !== ownerProfileId) {
      throw new ForbiddenAppException(ErrorCode.CATEGORY_NOT_OWNED);
    }

    // Filter target profiles: must belong to the user and not be the owner profile itself
    const targetIds = dto.targetProfileIds.filter((id) => id !== ownerProfileId);
    if (targetIds.length === 0) {
      throw new BadRequestAppException(ErrorCode.SHARE_TARGET_PROFILES_REQUIRED);
    }

    const validProfiles = await this.profileRepository.find({
      where: { id: In(targetIds), userId },
    });

    if (validProfiles.length !== targetIds.length) {
      throw new BadRequestAppException(ErrorCode.SHARE_TARGET_PROFILES_INVALID);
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
          purpose: category.purpose,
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
        existingTargetCategory.purpose = category.purpose;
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
      throw new NotFoundAppException(ErrorCode.CATEGORY_NOT_FOUND);
    }

    if (category.profileId !== ownerProfileId) {
      throw new ForbiddenAppException(ErrorCode.CATEGORY_NOT_OWNED);
    }

    return this.categoryShareRepository.find({
      where: { categorySlug: slug },
      relations: { targetProfile: true },
    });
  }
}
