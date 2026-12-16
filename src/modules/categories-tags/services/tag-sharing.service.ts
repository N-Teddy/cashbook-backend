import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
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
      throw new NotFoundException(`Tag with slug '${slug}' not found`);
    }

    if (!tag.profileId) {
      throw new BadRequestException(
        'System default tags are global and cannot be explicitly shared',
      );
    }

    if (tag.profileId !== ownerProfileId) {
      throw new ForbiddenException(
        'You can only manage sharing settings for tags owned by your active profile',
      );
    }

    const targetIds = dto.targetProfileIds.filter((id) => id !== ownerProfileId);
    if (targetIds.length === 0) {
      throw new BadRequestException(
        'Target profiles must be valid profiles distinct from active profile',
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
          syncStatus: 'synced',
        });
        await this.tagRepository.save(clonedTag);
      } else if (existingTargetTag.deletedAt) {
        existingTargetTag.deletedAt = null;
        existingTargetTag.archivedAt = null;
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
      throw new NotFoundException(`Tag with slug '${slug}' not found`);
    }

    if (tag.profileId !== ownerProfileId) {
      throw new ForbiddenException(
        'You can only view sharing details for tags owned by your active profile',
      );
    }

    return this.tagShareRepository.find({
      where: { tagSlug: slug },
      relations: { targetProfile: true },
    });
  }
}
