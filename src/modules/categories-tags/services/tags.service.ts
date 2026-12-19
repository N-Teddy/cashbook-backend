import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import {
  BadRequestAppException,
  ConflictAppException,
  ForbiddenAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { generateSlug } from '../../../common/utils/slug.util';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { TagEntity } from '../../../database/entities/tag.entity';
import { CreateTagDto } from '../dto/create-tag.dto';
import { QueryTagsDto } from '../dto/query-tags.dto';
import { UpdateTagDto } from '../dto/update-tag.dto';
import { readHidden, setHidden } from '../hidden-labels.util';

/** A tag as the profile sees it: how much it is used and whether this profile hid it. */
export type TagView = TagEntity & { transactionCount: number; hidden: boolean };

@Injectable()
export class TagsService {
  constructor(
    @InjectRepository(TagEntity)
    private readonly tagRepository: Repository<TagEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
  ) {}

  /**
   * Retrieves tags accessible by active profile:
   * 1. System defaults (profileId IS NULL)
   * 2. Custom tags owned by active profile (profileId = :profileId)
   */
  async findAll(profileId: string, query: QueryTagsDto): Promise<TagView[]> {
    const qb = this.tagRepository
      .createQueryBuilder('tag')
      .where('(tag.profile_id IS NULL OR tag.profile_id = :profileId)', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('tag.archived_at IS NULL');
    }

    qb.orderBy('tag.name', 'ASC');

    const [tags, usage, hidden] = await Promise.all([
      qb.getMany(),
      this.tagRepository.query(
        `SELECT tt.tag_slug AS slug, COUNT(*)::int AS count
           FROM transaction_tags tt
           JOIN transactions t ON t.id = tt.transaction_id
          WHERE t.profile_id = $1
          GROUP BY tt.tag_slug`,
        [profileId],
      ) as Promise<{ slug: string; count: number }[]>,
      readHidden(this.profileRepository, profileId, 'hiddenTagSlugs'),
    ]);
    const used = new Map(usage.map((u) => [u.slug, u.count]));
    return tags.map((tag) =>
      Object.assign(tag, {
        transactionCount: used.get(tag.slug) ?? 0,
        hidden: hidden.includes(tag.slug),
      }),
    );
  }

  /** Hide or show a default tag in this profile; other profiles keep seeing it. */
  async setHidden(profileId: string, slug: string, hidden: boolean): Promise<TagEntity> {
    const tag = await this.findBySlug(profileId, slug);
    if (tag.profileId) {
      throw new BadRequestAppException(ErrorCode.TAG_NOT_DEFAULT);
    }
    await setHidden(this.profileRepository, profileId, 'hiddenTagSlugs', slug, hidden);
    return Object.assign(tag, { hidden });
  }

  /**
   * Finds a tag by slug and verifies active profile accessibility.
   */
  async findBySlug(profileId: string, slug: string): Promise<TagEntity> {
    const tag = await this.tagRepository.findOne({
      where: { slug },
    });

    if (!tag) {
      throw new NotFoundAppException(ErrorCode.TAG_NOT_FOUND);
    }

    if (!tag.profileId || tag.profileId === profileId) {
      return tag;
    }

    throw new NotFoundAppException(ErrorCode.TAG_NOT_FOUND);
  }

  /**
   * Creates a new custom tag for active profile space.
   */
  async create(profileId: string, dto: CreateTagDto): Promise<TagEntity> {
    const slug = generateSlug(dto.name, profileId);

    const existing = await this.tagRepository.findOne({
      where: { slug },
      withDeleted: true,
    });

    if (existing) {
      if (existing.deletedAt) {
        existing.deletedAt = null;
        existing.name = dto.name;
        existing.color = dto.color ?? null;
        existing.archivedAt = null;
        return this.tagRepository.save(existing);
      }
      throw new ConflictAppException(ErrorCode.TAG_ALREADY_EXISTS, { name: dto.name });
    }

    const tag = this.tagRepository.create({
      slug,
      profileId,
      name: dto.name,
      color: dto.color ?? null,
      syncStatus: 'synced',
    });

    return this.tagRepository.save(tag);
  }

  /**
   * Updates custom tag details. Preserves immutable slug.
   * System defaults are read-only.
   */
  async update(profileId: string, slug: string, dto: UpdateTagDto): Promise<TagEntity> {
    const tag = await this.findOwnedOrThrow(profileId, slug);

    if (dto.name !== undefined) tag.name = dto.name;
    if (dto.color !== undefined) tag.color = dto.color;

    return this.tagRepository.save(tag);
  }

  /**
   * Archives a custom tag. Hidden from pickers but preserved for historical transactions.
   */
  async archive(profileId: string, slug: string): Promise<TagEntity> {
    const tag = await this.findOwnedOrThrow(profileId, slug);

    tag.archivedAt = new Date();
    return this.tagRepository.save(tag);
  }

  /**
   * Unarchives a custom tag.
   */
  async unarchive(profileId: string, slug: string): Promise<TagEntity> {
    const tag = await this.findOwnedOrThrow(profileId, slug);

    tag.archivedAt = null;
    return this.tagRepository.save(tag);
  }

  /**
   * Soft deletes a custom tag.
   */
  async delete(profileId: string, slug: string): Promise<void> {
    const tag = await this.findOwnedOrThrow(profileId, slug);

    // Archived/reversed rows count too: deleting would orphan their history.
    const used = await this.tagRepository.query(
      'SELECT 1 FROM transaction_tags WHERE tag_slug = $1 LIMIT 1',
      [slug],
    );
    if (used.length > 0) {
      throw new BadRequestAppException(ErrorCode.TAG_IN_USE, { name: tag.name });
    }

    await this.tagRepository.softDelete(slug);
  }

  /** Loads a tag the active profile owns, or throws the same 404/403 every write endpoint used before. */
  private async findOwnedOrThrow(profileId: string, slug: string): Promise<TagEntity> {
    const tag = await this.tagRepository.findOne({ where: { slug } });
    if (!tag) {
      throw new NotFoundAppException(ErrorCode.TAG_NOT_FOUND);
    }
    if (!tag.profileId) {
      throw new ForbiddenAppException(ErrorCode.TAG_SYSTEM_READ_ONLY);
    }
    if (tag.profileId !== profileId) {
      throw new ForbiddenAppException(ErrorCode.TAG_NOT_OWNED);
    }
    return tag;
  }
}
