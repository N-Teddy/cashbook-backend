import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, ObjectLiteral, Repository } from 'typeorm';
import { CollectionStatus } from '../../../common/enums/collection-status.enum';
import {
  CategoryEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  TagEntity,
} from '../../../database/entities';

/**
 * What a transaction may point to: owned by the profile (categories and tags may also be
 * system ones), and not archived or closed. Every flow that writes or re-points a
 * transaction resolves its references here, so the rules cannot drift between them.
 */
@Injectable()
export class TransactionRefsService {
  constructor(
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(CollectionEntity)
    private readonly collectionRepository: Repository<CollectionEntity>,
    @InjectRepository(PlaceEntity)
    private readonly placeRepository: Repository<PlaceEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(TagEntity)
    private readonly tagRepository: Repository<TagEntity>,
  ) {}

  private repo<T extends ObjectLiteral>(fallback: Repository<T>, manager?: EntityManager) {
    return manager ? manager.getRepository<T>(fallback.target) : fallback;
  }

  async fund(profileId: string, id: string): Promise<FundEntity> {
    const fund = await this.fundRepository.findOne({ where: { id, profileId } });
    if (!fund) throw new NotFoundException(`Fund with ID '${id}' not found`);
    if (fund.archivedAt) throw new BadRequestException(`Fund '${fund.name}' is archived.`);
    return fund;
  }

  /** Only an active, unarchived collection takes new transactions. */
  async openCollection(profileId: string, id: string): Promise<CollectionEntity> {
    const collection = await this.collectionRepository.findOne({ where: { id, profileId } });
    if (!collection) throw new NotFoundException(`Collection with ID '${id}' not found`);
    if (collection.archivedAt) {
      throw new BadRequestException(`Collection '${collection.name}' is archived.`);
    }
    if (collection.status !== CollectionStatus.ACTIVE) {
      throw new BadRequestException(`Collection '${collection.name}' is ${collection.status}.`);
    }
    return collection;
  }

  async place(profileId: string, id: string): Promise<PlaceEntity> {
    const place = await this.placeRepository.findOne({ where: { id, profileId } });
    if (!place) throw new NotFoundException(`Place with ID '${id}' not found`);
    if (place.archivedAt) throw new BadRequestException(`Place '${place.name}' is archived.`);
    return place;
  }

  /** The profile's own category or a system one, not archived. */
  async category(
    profileId: string,
    slug: string,
    manager?: EntityManager,
  ): Promise<CategoryEntity> {
    const category = await this.repo(this.categoryRepository, manager).findOne({
      where: [
        { slug, profileId },
        { slug, profileId: IsNull() },
      ],
    });
    if (!category) throw new NotFoundException(`Category with slug '${slug}' not found`);
    if (category.archivedAt) {
      throw new BadRequestException(`Category '${category.name}' is archived.`);
    }
    return category;
  }

  /** Every id must be one of the profile's people (duplicates are refused, as before). */
  async people(profileId: string, ids: string[]): Promise<PersonEntity[]> {
    if (ids.length === 0) return [];
    const people = await this.personRepository.find({ where: { id: In(ids), profileId } });
    if (people.length !== ids.length) {
      throw new NotFoundException(
        'One or more Person IDs were not found or do not belong to active profile space',
      );
    }
    return people;
  }

  async tags(profileId: string, slugs: string[]): Promise<TagEntity[]> {
    if (slugs.length === 0) return [];
    const tags = await this.tagRepository.find({
      where: [
        { slug: In(slugs), profileId },
        { slug: In(slugs), profileId: IsNull() },
      ],
    });
    if (tags.length !== slugs.length) {
      throw new NotFoundException('One or more Tag slugs were not found');
    }
    return tags;
  }
}
