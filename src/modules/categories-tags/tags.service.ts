import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TagEntity } from '../../database/entities/tag.entity';
import { TagShareEntity } from '../../database/entities/tag-share.entity';
import { CreateTagDto } from './dto/create-tag.dto';
import { QueryTagsDto } from './dto/query-tags.dto';
import { ShareEntityDto } from './dto/share-entity.dto';
import { UpdateTagDto } from './dto/update-tag.dto';

@Injectable()
export class TagsService {
  constructor(
    @InjectRepository(TagEntity)
    private readonly tagRepository: Repository<TagEntity>,
    @InjectRepository(TagShareEntity)
    private readonly tagShareRepository: Repository<TagShareEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
  ) {}

  /**
   * Generates a unique, deterministic slug for a user custom tag.
   * System default tags are simple lowercased strings (e.g., 'family').
   * Custom tags use slugified name concatenated with active profile ID.
   */
  private generateSlug(name: string, profileId: string): string {
    const baseSlug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const cleanBase = baseSlug || 'tag';
    return `${cleanBase}_${profileId}`;
  }

  /**
   * Retrieves tags accessible by active profile:
   * 1. System defaults (profileId IS NULL)
   * 2. Custom tags owned by active profile (profileId = :profileId)
   */
  async findAll(profileId: string, query: QueryTagsDto): Promise<TagEntity[]> {
    const qb = this.tagRepository
      .createQueryBuilder('tag')
      .where('(tag.profile_id IS NULL OR tag.profile_id = :profileId)', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('tag.archived_at IS NULL');
    }

    qb.orderBy('tag.name', 'ASC');

    return qb.getMany();
  }

  /**
   * Finds a tag by slug and verifies active profile accessibility.
   */
  async findBySlug(profileId: string, slug: string): Promise<TagEntity> {
    const tag = await this.tagRepository.findOne({
      where: { slug },
    });

    if (!tag) {
      throw new NotFoundException(`Tag with slug '${slug}' not found`);
    }

    if (!tag.profileId || tag.profileId === profileId) {
      return tag;
    }

    throw new NotFoundException(`Tag with slug '${slug}' not found`);
  }

  /**
   * Creates a new custom tag for active profile space.
   */
  async create(profileId: string, dto: CreateTagDto): Promise<TagEntity> {
    const slug = this.generateSlug(dto.name, profileId);

    const existing = await this.tagRepository.findOne({
      where: { slug },
      withDeleted: true,
    });

    if (existing) {
      if (existing.deletedAt) {
        existing.deletedAt = null;
        existing.name = dto.name;
        existing.archivedAt = null;
        return this.tagRepository.save(existing);
      }
      throw new ConflictException(`Tag with name '${dto.name}' already exists in your profile`);
    }

    const tag = this.tagRepository.create({
      slug,
      profileId,
      name: dto.name,
      syncStatus: 'synced',
    });

    return this.tagRepository.save(tag);
  }

  /**
   * Updates custom tag details. Preserves immutable slug.
   * System defaults are read-only.
   */
  async update(profileId: string, slug: string, dto: UpdateTagDto): Promise<TagEntity> {
    const tag = await this.tagRepository.findOne({ where: { slug } });

    if (!tag) {
      throw new NotFoundException(`Tag with slug '${slug}' not found`);
    }

    if (!tag.profileId) {
      throw new ForbiddenException('System default tags are read-only and cannot be modified');
    }

    if (tag.profileId !== profileId) {
      throw new ForbiddenException('You can only modify tags owned by your active profile');
    }

    if (dto.name !== undefined) tag.name = dto.name;

    return this.tagRepository.save(tag);
  }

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
      const targetSlug = this.generateSlug(tag.name, targetProfile.id);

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

  /**
   * Archives a custom tag. Hidden from pickers but preserved for historical transactions.
   */
  async archive(profileId: string, slug: string): Promise<TagEntity> {
    const tag = await this.tagRepository.findOne({ where: { slug } });

    if (!tag) {
      throw new NotFoundException(`Tag with slug '${slug}' not found`);
    }

    if (!tag.profileId) {
      throw new ForbiddenException('System default tags cannot be archived');
    }

    if (tag.profileId !== profileId) {
      throw new ForbiddenException('You can only archive tags owned by your active profile');
    }

    tag.archivedAt = new Date();
    return this.tagRepository.save(tag);
  }

  /**
   * Unarchives a custom tag.
   */
  async unarchive(profileId: string, slug: string): Promise<TagEntity> {
    const tag = await this.tagRepository.findOne({ where: { slug } });

    if (!tag) {
      throw new NotFoundException(`Tag with slug '${slug}' not found`);
    }

    if (!tag.profileId) {
      throw new ForbiddenException('System default tags cannot be unarchived');
    }

    if (tag.profileId !== profileId) {
      throw new ForbiddenException('You can only unarchive tags owned by your active profile');
    }

    tag.archivedAt = null;
    return this.tagRepository.save(tag);
  }

  /**
   * Soft deletes a custom tag.
   */
  async delete(profileId: string, slug: string): Promise<{ message: string }> {
    const tag = await this.tagRepository.findOne({ where: { slug } });

    if (!tag) {
      throw new NotFoundException(`Tag with slug '${slug}' not found`);
    }

    if (!tag.profileId) {
      throw new ForbiddenException('System default tags cannot be deleted');
    }

    if (tag.profileId !== profileId) {
      throw new ForbiddenException('You can only delete tags owned by your active profile');
    }

    await this.tagRepository.softDelete(slug);
    return { message: 'Tag deleted successfully' };
  }
}
