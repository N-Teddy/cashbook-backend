import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { generateSlug } from '../../../common/utils/slug.util';
import { TagEntity } from '../../../database/entities/tag.entity';
import { CreateTagDto } from '../dto/create-tag.dto';
import { QueryTagsDto } from '../dto/query-tags.dto';
import { UpdateTagDto } from '../dto/update-tag.dto';

@Injectable()
export class TagsService {
  constructor(
    @InjectRepository(TagEntity)
    private readonly tagRepository: Repository<TagEntity>,
  ) {}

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
    const slug = generateSlug(dto.name, profileId);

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
