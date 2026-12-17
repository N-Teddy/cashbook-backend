import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityTarget, IsNull, ObjectLiteral, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { AccountEntity } from '../../../database/entities/account.entity';
import { CategoryEntity } from '../../../database/entities/category.entity';
import { CollectionEntity } from '../../../database/entities/collection.entity';
import { FundEntity } from '../../../database/entities/fund.entity';
import { PlaceEntity } from '../../../database/entities/place.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { TemplateEntity } from '../../../database/entities/template.entity';
import { TransactionsService } from '../../transactions/services/transactions.service';
import { GENERIC_TRANSACTION_TYPES } from '../../transactions/transaction-types.constants';
import { CreateTemplateDto } from '../dto/create-template.dto';
import { ExecuteTemplateDto } from '../dto/execute-template.dto';
import { QueryTemplatesDto } from '../dto/query-templates.dto';
import { UpdateTemplateDto } from '../dto/update-template.dto';

@Injectable()
export class TemplatesService {
  constructor(
    @InjectRepository(TemplateEntity)
    private readonly templatesRepository: Repository<TemplateEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profilesRepository: Repository<ProfileEntity>,
    private readonly transactionsService: TransactionsService,
  ) {}

  /** A template executes through POST /transactions, so it can only hold the types that endpoint takes. */
  private assertGenericType(type: TransactionType): void {
    if (!GENERIC_TRANSACTION_TYPES.includes(type)) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_TYPE_NOT_ALLOWED, { type });
    }
  }

  /** Every referenced id must belong to the active profile (categories may also be system ones). */
  private async assertOwnedRefs(profileId: string, dto: Partial<CreateTemplateDto>): Promise<void> {
    const { manager } = this.templatesRepository;
    const refs: [string | undefined, EntityTarget<ObjectLiteral>, string][] = [
      [dto.accountId, AccountEntity, 'Account'],
      [dto.fundId, FundEntity, 'Fund'],
      [dto.collectionId, CollectionEntity, 'Collection'],
      [dto.placeId, PlaceEntity, 'Place'],
    ];
    for (const [id, entity, label] of refs) {
      if (id && !(await manager.exists(entity, { where: { id, profileId } }))) {
        throw new NotFoundAppException(ErrorCode.TEMPLATE_REFERENCE_NOT_FOUND, undefined, {
          field: label.toLowerCase(),
          id,
        });
      }
    }
    if (
      dto.categorySlug &&
      !(await manager.exists(CategoryEntity, {
        where: [
          { slug: dto.categorySlug, profileId },
          { slug: dto.categorySlug, profileId: IsNull() },
        ],
      }))
    ) {
      throw new NotFoundAppException(ErrorCode.TEMPLATE_CATEGORY_NOT_FOUND, {
        slug: dto.categorySlug,
      });
    }
  }

  async create(profileId: string, dto: CreateTemplateDto): Promise<TemplateEntity> {
    this.assertGenericType(dto.type);
    await this.assertOwnedRefs(profileId, dto);
    const template = this.templatesRepository.create({
      ...dto,
      profileId,
    });
    return this.templatesRepository.save(template);
  }

  async findAll(profileId: string, query: QueryTemplatesDto): Promise<TemplateEntity[]> {
    const qb = this.templatesRepository
      .createQueryBuilder('template')
      .leftJoinAndSelect('template.account', 'account')
      .leftJoinAndSelect('template.fund', 'fund')
      .leftJoinAndSelect('template.collection', 'collection')
      .leftJoinAndSelect('template.place', 'place')
      .leftJoinAndSelect('template.category', 'category')
      .where('template.profileId = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('template.archivedAt IS NULL');
    }

    qb.orderBy('template.createdAt', 'DESC');
    return qb.getMany();
  }

  async findOne(profileId: string, id: string): Promise<TemplateEntity> {
    const template = await this.templatesRepository.findOne({
      where: { id, profileId },
      relations: {
        account: true,
        fund: true,
        collection: true,
        place: true,
        category: true,
      },
    });

    if (!template) {
      throw new NotFoundAppException(ErrorCode.TEMPLATE_NOT_FOUND);
    }

    return template;
  }

  async update(profileId: string, id: string, dto: UpdateTemplateDto): Promise<TemplateEntity> {
    const template = await this.findOne(profileId, id);

    if (template.archivedAt) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_ARCHIVED_UPDATE);
    }
    if (dto.type) this.assertGenericType(dto.type);
    await this.assertOwnedRefs(profileId, dto);

    Object.assign(template, dto);
    // The relations loaded by findOne would override the FK columns on save; let the columns decide.
    template.account = undefined;
    template.fund = undefined;
    template.collection = undefined;
    template.place = undefined;
    template.category = undefined;
    await this.templatesRepository.save(template);
    return this.findOne(profileId, id);
  }

  async archive(profileId: string, id: string): Promise<TemplateEntity> {
    const template = await this.findOne(profileId, id);
    template.archivedAt = new Date();
    return this.templatesRepository.save(template);
  }

  async execute(profileId: string, id: string, dto: ExecuteTemplateDto) {
    const template = await this.findOne(profileId, id);

    if (template.archivedAt) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_ARCHIVED_EXECUTE);
    }

    const profile = await this.profilesRepository.findOne({ where: { id: profileId } });
    if (!profile) {
      throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
    }

    const amount = dto.amount ?? template.amount;
    if (!amount || amount <= 0) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_AMOUNT_REQUIRED);
    }

    const accountId = dto.accountId ?? template.accountId;
    if (!accountId) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_ACCOUNT_REQUIRED);
    }

    const transactionDto = {
      type: template.type,
      amount,
      currency: template.currency || profile.currency,
      date: dto.date || new Date().toISOString(),
      description:
        dto.description ?? template.description ?? `Executed from template: ${template.name}`,
      accountId,
      fundId: template.fundId || undefined,
      collectionId: template.collectionId || undefined,
      placeId: template.placeId || undefined,
      categorySlug: template.categorySlug || undefined,
    };

    return this.transactionsService.create(profileId, transactionDto);
  }
}
