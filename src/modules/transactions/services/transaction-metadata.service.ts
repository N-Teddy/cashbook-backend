import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { BadRequestAppException } from '../../../common/exceptions/app.exception';
import { AttachmentEntity, TransactionEntity } from '../../../database/entities';
import { UploadService } from '../../upload/services/upload.service';
import { UpdateTransactionMetadataDto } from '../dto';
import { GENERIC_TRANSACTION_TYPES } from '../transaction-types.constants';
import { TransactionQueryService } from './transaction-query.service';
import { TransactionRefsService } from './transaction-refs.service';

/** Non-financial edits: metadata, archiving and attachments. */
@Injectable()
export class TransactionMetadataService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(AttachmentEntity)
    private readonly attachmentRepository: Repository<AttachmentEntity>,
    private readonly refs: TransactionRefsService,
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

    // Same reference rules as create; a value the transaction already has is kept as-is.
    if (dto.categorySlug !== undefined && dto.categorySlug !== transaction.categorySlug) {
      if (dto.categorySlug) await this.refs.category(profileId, dto.categorySlug);
      transaction.categorySlug = dto.categorySlug || null;
    }

    if (dto.collectionId !== undefined && dto.collectionId !== transaction.collectionId) {
      if (dto.collectionId) await this.refs.openCollection(profileId, dto.collectionId);
      transaction.collectionId = dto.collectionId || null;
    }

    if (dto.placeId !== undefined && dto.placeId !== transaction.placeId) {
      if (dto.placeId) await this.refs.place(profileId, dto.placeId);
      transaction.placeId = dto.placeId || null;
    }

    if (dto.personIds !== undefined) {
      // On debt, repayment and write-off rows the linked people *are* the debt; only informational links are editable.
      if (!GENERIC_TRANSACTION_TYPES.includes(transaction.type)) {
        throw new BadRequestAppException(ErrorCode.TRANSACTION_PEOPLE_NOT_EDITABLE, {
          type: transaction.type,
        });
      }
      transaction.people = await this.refs.people(profileId, dto.personIds ?? []); // null clears
    }

    if (dto.tagSlugs !== undefined) {
      transaction.tags = await this.refs.tags(profileId, dto.tagSlugs ?? []); // null clears
    }

    // The relations loaded by findOne would override the FK columns on save; let the columns decide.
    transaction.category = undefined;
    transaction.collection = undefined;
    transaction.place = undefined;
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
      throw new BadRequestAppException(ErrorCode.TRANSACTION_ATTACHMENT_FILE_REQUIRED);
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
