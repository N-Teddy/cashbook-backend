import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { PersonEntity } from '../../../database/entities/person.entity';
import { LedgerService, PersonDebtSummary } from '../../ledger/services/ledger.service';
import { UploadService } from '../../upload/services/upload.service';
import { CreatePersonDto } from '../dto/create-person.dto';
import { QueryPeopleDto } from '../dto/query-people.dto';
import { UpdatePersonDto } from '../dto/update-person.dto';

export type { PersonDebtSummary };

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    private readonly uploadService: UploadService,
    private readonly ledgerService: LedgerService,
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

    const [people, balances] = await Promise.all([
      qb.getMany(),
      this.ledgerService.getPeopleBalances(profileId),
    ]);
    return people.map((p) => this.withBalance(p, balances));
  }

  private withBalance(
    person: PersonEntity,
    balances: Map<string, { netBalance: number; transactionCount: number }>,
  ): PersonEntity {
    const b = balances.get(person.id);
    person.netBalance = b?.netBalance ?? 0;
    person.transactionCount = b?.transactionCount ?? 0;
    return person;
  }

  /**
   * Finds a specific person by ID and verifies profile ownership.
   */
  async findOne(profileId: string, id: string): Promise<PersonEntity> {
    const person = await this.personRepository.findOne({
      where: { id, profileId },
    });

    if (!person) {
      throw new NotFoundAppException(ErrorCode.PERSON_NOT_FOUND);
    }

    return this.withBalance(person, await this.ledgerService.getPeopleBalances(profileId, id));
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
      phone: dto.phone ?? null,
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
    if (dto.phone !== undefined) person.phone = dto.phone;
    if (dto.notes !== undefined) person.notes = dto.notes;

    return this.personRepository.save(person);
  }

  /**
   * Archives a person.
   * Business Rule: Zero-debt constraint - Person must have net zero balance to be archived.
   */
  async archive(profileId: string, id: string): Promise<PersonEntity> {
    const person = await this.findOne(profileId, id);

    const debtSummary = await this.ledgerService.getPersonDebtSummary(profileId, id);
    if (debtSummary.netBalance !== 0) {
      throw new BadRequestAppException(ErrorCode.PERSON_ARCHIVE_WITH_DEBT, {
        balance: debtSummary.netBalance.toFixed(2),
      });
    }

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
   * Business Rule: Zero-debt constraint - Person must have net zero balance to be soft deleted.
   */
  async delete(profileId: string, id: string): Promise<void> {
    const person = await this.findOne(profileId, id);

    const debtSummary = await this.ledgerService.getPersonDebtSummary(profileId, id);
    if (debtSummary.netBalance !== 0) {
      throw new BadRequestAppException(ErrorCode.PERSON_DELETE_WITH_DEBT, {
        balance: debtSummary.netBalance.toFixed(2),
      });
    }

    // Invariant: Contacts with transaction history must be archived, never deleted.
    const txCount = await this.personRepository.manager
      .createQueryBuilder()
      .select('1')
      .from('transaction_people', 'tp')
      .where('tp.person_id = :personId', { personId: id })
      .getCount();

    if (txCount > 0) {
      throw new BadRequestAppException(ErrorCode.PERSON_DELETE_HAS_TRANSACTIONS, {
        name: person.name,
        count: txCount,
      });
    }

    await this.personRepository.softDelete(id);
  }

  /**
   * Calculates dynamic net debt balance summary for a person via Ledger Engine.
   * Enforces Gift Neutrality and Write-off tracking.
   */
  async getDebtSummary(profileId: string, id: string): Promise<PersonDebtSummary> {
    return this.ledgerService.getPersonDebtSummary(profileId, id);
  }

  async uploadImage(
    profileId: string,
    id: string,
    file: Express.Multer.File,
  ): Promise<PersonEntity> {
    const person = await this.findOne(profileId, id);
    const result = await this.uploadService.uploadFile(file, 'people/avatars', true);
    person.image = result.url;
    return this.personRepository.save(person);
  }
}
