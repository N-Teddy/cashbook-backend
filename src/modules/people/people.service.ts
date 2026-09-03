import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../common/constants/sync-status.constants';
import { PersonEntity } from '../../database/entities/person.entity';
import { UploadService } from '../upload/upload.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { QueryPeopleDto } from './dto/query-people.dto';
import { UpdatePersonDto } from './dto/update-person.dto';

export interface PersonDebtSummary {
  personId: string;
  name: string;
  totalBorrowed: number;
  totalLent: number;
  netBalance: number;
}

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    private readonly uploadService: UploadService,
  ) {}

  /**
   * Retrieves people for the active profile with optional filtering.
   */
  async findAll(profileId: string, query: QueryPeopleDto): Promise<PersonEntity[]> {
    const qb = this.personRepository
      .createQueryBuilder('person')
      .where('person.profile_id = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('person.archived_at IS NULL');
    }

    if (query.search) {
      qb.andWhere('(person.name ILIKE :search OR person.relationship ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    qb.orderBy('person.name', 'ASC');

    return qb.getMany();
  }

  /**
   * Finds a specific person by ID and verifies profile ownership.
   */
  async findOne(profileId: string, id: string): Promise<PersonEntity> {
    const person = await this.personRepository.findOne({
      where: { id, profileId },
    });

    if (!person) {
      throw new NotFoundException(`Person with ID '${id}' not found`);
    }

    return person;
  }

  /**
   * Creates a new person under the active profile space.
   */
  async create(profileId: string, dto: CreatePersonDto): Promise<PersonEntity> {
    const person = this.personRepository.create({
      profileId,
      name: dto.name,
      image: dto.image ?? null,
      relationship: dto.relationship ?? null,
      notes: dto.notes ?? null,
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    return this.personRepository.save(person);
  }

  /**
   * Updates person details.
   */
  async update(profileId: string, id: string, dto: UpdatePersonDto): Promise<PersonEntity> {
    const person = await this.findOne(profileId, id);

    if (dto.name !== undefined) person.name = dto.name;
    if (dto.image !== undefined) person.image = dto.image;
    if (dto.relationship !== undefined) person.relationship = dto.relationship;
    if (dto.notes !== undefined) person.notes = dto.notes;

    return this.personRepository.save(person);
  }

  /**
   * Archives a person.
   */
  async archive(profileId: string, id: string): Promise<PersonEntity> {
    const person = await this.findOne(profileId, id);

    person.archivedAt = new Date();
    return this.personRepository.save(person);
  }

  /**
   * Unarchives a person.
   */
  async unarchive(profileId: string, id: string): Promise<PersonEntity> {
    const person = await this.findOne(profileId, id);

    person.archivedAt = null;
    return this.personRepository.save(person);
  }

  /**
   * Soft deletes a person.
   * Note: Permanent deletion is prohibited if historical transactions exist;
   * soft deletion is safe as historical transaction links are maintained.
   */
  async delete(profileId: string, id: string): Promise<{ message: string }> {
    await this.findOne(profileId, id);

    await this.personRepository.softDelete(id);
    return { message: 'Person deleted successfully' };
  }

  /**
   * Calculates dynamic net debt balance summary for a person.
   * Gift Neutrality Rule: Gifts exert zero impact on net debt balance.
   */
  async getDebtSummary(profileId: string, id: string): Promise<PersonDebtSummary> {
    const person = await this.findOne(profileId, id);

    // Dynamic debt calculations will aggregate debt transactions (Borrow, Lend, Repay)
    // when ledger engine is integrated. For now, return zeroed summary structure.
    return {
      personId: person.id,
      name: person.name,
      totalBorrowed: 0,
      totalLent: 0,
      netBalance: 0,
    };
  }

  async uploadImage(
    profileId: string,
    id: string,
    file: Express.Multer.File,
  ): Promise<PersonEntity> {
    const person = await this.findOne(profileId, id);
    const result = await this.uploadService.uploadFile(file, 'people/avatars');
    person.image = result.url;
    return this.personRepository.save(person);
  }
}
