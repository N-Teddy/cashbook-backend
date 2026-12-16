import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { PlaceType } from '../../../common/enums/place-type.enum';
import { PlaceEntity } from '../../../database/entities/place.entity';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { LedgerService } from '../../ledger/services/ledger.service';
import { UploadService } from '../../upload/services/upload.service';
import { CreatePlaceDto } from '../dto/create-place.dto';
import { QueryPlacesDto } from '../dto/query-places.dto';
import { UpdatePlaceDto } from '../dto/update-place.dto';

@Injectable()
export class PlacesService {
  constructor(
    @InjectRepository(PlaceEntity)
    private readonly placeRepository: Repository<PlaceEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    private readonly ledgerService: LedgerService,
    private readonly uploadService: UploadService,
  ) {}

  /**
   * Retrieves places for the active profile with optional filtering.
   */
  async findAll(profileId: string, query: QueryPlacesDto): Promise<PlaceEntity[]> {
    const qb = this.placeRepository
      .createQueryBuilder('place')
      .where('place.profile_id = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('place.archived_at IS NULL');
    }

    if (query.type) {
      qb.andWhere('place.type = :type', { type: query.type });
    }

    if (query.search) {
      qb.andWhere('(place.name ILIKE :search OR place.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    qb.orderBy('place.name', 'ASC');

    return qb.getMany();
  }

  /**
   * Finds a specific place by ID and verifies profile ownership.
   */
  async findOne(profileId: string, id: string): Promise<PlaceEntity> {
    const place = await this.placeRepository.findOne({
      where: { id, profileId },
    });

    if (!place) {
      throw new NotFoundException(`Place with ID '${id}' not found`);
    }

    return place;
  }

  /**
   * Creates a new place under the active profile space.
   */
  async create(profileId: string, dto: CreatePlaceDto): Promise<PlaceEntity> {
    const place = this.placeRepository.create({
      profileId,
      name: dto.name,
      type: dto.type ?? PlaceType.CUSTOM,
      description: dto.description ?? null,
      image: dto.image ?? null,
      color: dto.color ?? null,
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    return this.placeRepository.save(place);
  }

  /**
   * Updates place details.
   */
  async update(profileId: string, id: string, dto: UpdatePlaceDto): Promise<PlaceEntity> {
    const place = await this.findOne(profileId, id);

    if (dto.name !== undefined) place.name = dto.name;
    if (dto.type !== undefined) place.type = dto.type;
    if (dto.description !== undefined) place.description = dto.description;
    if (dto.image !== undefined) place.image = dto.image;
    if (dto.color !== undefined) place.color = dto.color;

    return this.placeRepository.save(place);
  }

  /**
   * Archives a place.
   */
  async archive(profileId: string, id: string): Promise<PlaceEntity> {
    const place = await this.findOne(profileId, id);

    place.archivedAt = new Date();
    return this.placeRepository.save(place);
  }

  /**
   * Unarchives a place.
   */
  async unarchive(profileId: string, id: string): Promise<PlaceEntity> {
    const place = await this.findOne(profileId, id);

    place.archivedAt = null;
    return this.placeRepository.save(place);
  }

  /**
   * Soft deletes a place with audit protection (UC-605).
   */
  async delete(profileId: string, id: string): Promise<{ message: string }> {
    await this.findOne(profileId, id);

    const txCount = await this.transactionRepository.count({
      where: { placeId: id, profileId },
    });

    if (txCount > 0) {
      throw new BadRequestException(
        'This place has transaction history and cannot be deleted. You can archive it instead to preserve audit history.',
      );
    }

    await this.placeRepository.softDelete(id);
    return { message: 'Place deleted successfully' };
  }

  /**
   * Retrieves aggregated financial summary for a place (UC-606).
   */
  async getSummary(profileId: string, id: string) {
    return this.ledgerService.getPlaceSummary(profileId, id);
  }

  async uploadImage(
    profileId: string,
    id: string,
    file: Express.Multer.File,
  ): Promise<PlaceEntity> {
    const place = await this.findOne(profileId, id);
    const result = await this.uploadService.uploadFile(file, 'places/images', true);
    place.image = result.url;
    return this.placeRepository.save(place);
  }
}
