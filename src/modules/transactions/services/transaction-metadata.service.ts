import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import {
  AttachmentEntity,
  CategoryEntity,
  CollectionEntity,
  PersonEntity,
  PlaceEntity,
  TagEntity,
  TransactionEntity,
} from '../../../database/entities';
import { UploadService } from '../../upload/services/upload.service';
import { UpdateTransactionMetadataDto } from '../dto';
import { GENERIC_TRANSACTION_TYPES } from '../transaction-types.constants';
import { TransactionQueryService } from './transaction-query.service';

/** Non-financial edits: metadata, archiving and attachments. */
@Injectable()
export class TransactionMetadataService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(AttachmentEntity)
    private readonly attachmentRepository: Repository<AttachmentEntity>,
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
    private readonly uploadService: UploadService,
    private readonly transactionQueryService: TransactionQueryService,
  ) {}

  /**
   * Updates non-financial metadata of a transaction.
   * Financial fields (amount, type, currency, accountId, split sources) are immutable.
   */
  async updateMetadata(
    profileId: string,
    id: string,
    dto: UpdateTransactionMetadataDto,
  ): Promise<TransactionEntity> {
    const transaction = await this.transactionQueryService.findOne(profileId, id);

    if (dto.description !== undefined) {
      transaction.description = dto.description;
    }

    if (dto.categorySlug !== undefined) {
      if (dto.categorySlug) {
        const category = await this.categoryRepository.findOne({
          where: [
            { slug: dto.categorySlug, profileId },
            { slug: dto.categorySlug, profileId: IsNull() },
          ],
        });
        if (!category) {
          throw new NotFoundException(`Category with slug '${dto.categorySlug}' not found`);
        }
        transaction.categorySlug = dto.categorySlug;
      } else {
        transaction.categorySlug = null;
      }
    }

    if (dto.collectionId !== undefined) {
      if (dto.collectionId) {
        const collection = await this.collectionRepository.findOne({
          where: { id: dto.collectionId, profileId },
        });
        if (!collection) {
          throw new NotFoundException(`Collection with ID '${dto.collectionId}' not found`);
        }
        transaction.collectionId = dto.collectionId;
      } else {
        transaction.collectionId = null;
      }
    }

    if (dto.placeId !== undefined) {
      if (dto.placeId) {
        const place = await this.placeRepository.findOne({
          where: { id: dto.placeId, profileId },
        });
        if (!place) {
          throw new NotFoundException(`Place with ID '${dto.placeId}' not found`);
        }
        transaction.placeId = dto.placeId;
      } else {
        transaction.placeId = null;
      }
    }

    if (dto.personIds !== undefined) {
      // On debt, repayment and write-off rows the linked people *are* the debt; only informational links are editable.
      if (!GENERIC_TRANSACTION_TYPES.includes(transaction.type)) {
        throw new BadRequestException(
          `People cannot be changed on a '${transaction.type}' transaction.`,
        );
      }
      if (dto.personIds.length > 0) {
        const people = await this.personRepository.find({
          where: { id: In(dto.personIds), profileId },
        });
        if (people.length !== dto.personIds.length) {
          throw new NotFoundException(
            'One or more Person IDs were not found or do not belong to active profile space',
          );
        }
        transaction.people = people;
      } else {
        transaction.people = [];
      }
    }

    if (dto.tagSlugs !== undefined) {
      if (dto.tagSlugs.length > 0) {
        const tags = await this.tagRepository.find({
          where: [
            { slug: In(dto.tagSlugs), profileId },
            { slug: In(dto.tagSlugs), profileId: IsNull() },
          ],
        });
        if (tags.length !== dto.tagSlugs.length) {
          throw new NotFoundException('One or more Tag slugs were not found');
        }
        transaction.tags = tags;
      } else {
        transaction.tags = [];
      }
    }

    await this.transactionRepository.save(transaction);
    return this.transactionQueryService.findOne(profileId, id);
  }

  /**
   * Archives a transaction.
   */
  async archive(profileId: string, id: string): Promise<TransactionEntity> {
    const transaction = await this.transactionQueryService.findOne(profileId, id);
    transaction.archivedAt = new Date();
    await this.transactionRepository.save(transaction);
    return this.transactionQueryService.findOne(profileId, id);
  }

  /**
   * Unarchives a transaction.
   */
  async unarchive(profileId: string, id: string): Promise<TransactionEntity> {
    const transaction = await this.transactionQueryService.findOne(profileId, id);
    transaction.archivedAt = null;
    await this.transactionRepository.save(transaction);
    return this.transactionQueryService.findOne(profileId, id);
  }

  /**
   * Uploads a file attachment for a transaction.
   */
  async uploadAttachment(
    profileId: string,
    transactionId: string,
    file: Express.Multer.File,
  ): Promise<AttachmentEntity> {
    if (!file) {
      throw new BadRequestException('File must be provided');
    }
    const transaction = await this.transactionQueryService.findOne(profileId, transactionId);
    const uploaded = await this.uploadService.uploadFile(file, 'transactions/attachments');

    const attachment = this.attachmentRepository.create({
      transactionId: transaction.id,
      transaction,
      fileUrl: uploaded.url,
      type: file.mimetype.startsWith('image/') ? 'image' : 'document',
    });

    return this.attachmentRepository.save(attachment);
  }
}
