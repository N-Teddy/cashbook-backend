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
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { TagEntity } from '../../../database/entities/tag.entity';
import { TagShareEntity } from '../../../database/entities/tag-share.entity';
import { ShareEntityDto } from '../dto/share-entity.dto';

/** Shares a tag with other profiles and lists who it is shared with. */
@Injectable()
export class TagSharingService {
  constructor(
    @InjectRepository(TagEntity)
    private readonly tagRepository: Repository<TagEntity>,
    @InjectRepository(TagShareEntity)
    private readonly tagShareRepository: Repository<TagShareEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
  ) {}

  /**
   * Shares a custom tag with target profiles by cloning the tag into target profile spaces.
   * Once shared, access cannot be revoked and target profiles own their copy independently.
   */
  async share(
    userId: string,
    ownerProfileId: string,
    slug: string,
    dto: ShareEntityDto,
  ): Promise<TagShareEntity[]> {
    const tag = await this.tagRepository.findOne({ where: { slug } });

    if (!tag) {
      throw new NotFoundAppException(ErrorCode.TAG_NOT_FOUND);
    }

    if (!tag.profileId) {
      throw new BadRequestAppException(ErrorCode.TAG_SYSTEM_NOT_SHAREABLE);
    }

    if (tag.profileId !== ownerProfileId) {
      throw new ForbiddenAppException(ErrorCode.TAG_NOT_OWNED);
    }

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

    const sharesToCreate: TagShareEntity[] = [];
    for (const targetProfile of validProfiles) {
      const targetSlug = generateSlug(tag.name, targetProfile.id);

      // Clone tag into target profile space if it does not already exist
      const existingTargetTag = await this.tagRepository.findOne({
        where: { slug: targetSlug },
        withDeleted: true,
      });

      if (!existingTargetTag) {
        const clonedTag = this.tagRepository.create({
          slug: targetSlug,
          profileId: targetProfile.id,
          name: tag.name,
          color: tag.color,
          syncStatus: 'synced',
        });
        await this.tagRepository.save(clonedTag);
      } else if (existingTargetTag.deletedAt) {
        existingTargetTag.deletedAt = null;
        existingTargetTag.archivedAt = null;
        existingTargetTag.color = tag.color;
        existingTargetTag.name = tag.name;
        await this.tagRepository.save(existingTargetTag);
      }

      const existingShare = await this.tagShareRepository.findOne({
        where: { tagSlug: slug, targetProfileId: targetProfile.id },
      });

      if (!existingShare) {
        const share = this.tagShareRepository.create({
          tagSlug: slug,
          targetProfileId: targetProfile.id,
        });
        sharesToCreate.push(share);
      }
    }

    if (sharesToCreate.length > 0) {
      await this.tagShareRepository.save(sharesToCreate);
    }

    return this.getShares(userId, ownerProfileId, slug);
  }

  /**
   * Lists all profile shares for a specific tag owned by active profile.
   */
  async getShares(
    _userId: string,
    ownerProfileId: string,
    slug: string,
  ): Promise<TagShareEntity[]> {
    const tag = await this.tagRepository.findOne({ where: { slug } });

    if (!tag) {
      throw new NotFoundAppException(ErrorCode.TAG_NOT_FOUND);
    }

    if (tag.profileId !== ownerProfileId) {
      throw new ForbiddenAppException(ErrorCode.TAG_NOT_OWNED);
    }

    return this.tagShareRepository.find({
      where: { tagSlug: slug },
      relations: { targetProfile: true },
    });
  }
}
