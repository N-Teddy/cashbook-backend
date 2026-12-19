import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, EntityTarget, IsNull, ObjectLiteral, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { GiftDirection } from '../../../common/enums/gift-direction.enum';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { AccountEntity } from '../../../database/entities/account.entity';
import { CategoryEntity } from '../../../database/entities/category.entity';
import { CollectionEntity } from '../../../database/entities/collection.entity';
import { FundEntity } from '../../../database/entities/fund.entity';
import { PersonEntity } from '../../../database/entities/person.entity';
import { PlaceEntity } from '../../../database/entities/place.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { TemplateEntity } from '../../../database/entities/template.entity';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { AccountsTransactionsService } from '../../accounts/services/accounts-transactions.service';
import { LedgerService } from '../../ledger/services/ledger.service';
import { PeopleTransactionsService } from '../../people/services/people-transactions.service';
import { TransactionMetadataService } from '../../transactions/services/transaction-metadata.service';
import { TransactionRefsService } from '../../transactions/services/transaction-refs.service';
import { TransactionsService } from '../../transactions/services/transactions.service';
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
    private readonly peopleTransactions: PeopleTransactionsService,
    private readonly accountsTransactions: AccountsTransactionsService,
    private readonly metadata: TransactionMetadataService,
    private readonly refs: TransactionRefsService,
    private readonly ledgerService: LedgerService,
  ) {}

  /** Expense, income, gift (with a person) and transfer (between two accounts). */
  private assertGenericType(type: TransactionType): void {
    if (!TEMPLATE_TYPES.includes(type)) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_TYPE_NOT_ALLOWED, { type });
    }
  }

  /** Every referenced id must belong to the active profile (categories may also be system ones). */
  private async assertOwnedRefs(profileId: string, dto: Partial<CreateTemplateDto>): Promise<void> {
    const { manager } = this.templatesRepository;
    const refs: [string | undefined, EntityTarget<ObjectLiteral>, string][] = [
      [dto.accountId, AccountEntity, 'Account'],
      [dto.toAccountId, AccountEntity, 'Account'],
      [dto.personId, PersonEntity, 'Person'],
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
    if (dto.tagSlugs?.length) await this.refs.tags(profileId, dto.tagSlugs);
  }

  /** A chosen collection means "specific"; any other setting drops it. */
  private settleCollection(t: Partial<TemplateEntity>) {
    if (t.collectionId) t.collectionPolicy = 'specific';
    else if (t.collectionPolicy === 'specific') t.collectionPolicy = 'none';
    if (t.collectionPolicy && t.collectionPolicy !== 'specific') t.collectionId = null;
  }

  async create(profileId: string, dto: CreateTemplateDto): Promise<TemplateEntity> {
    this.assertGenericType(dto.type);
    await this.assertOwnedRefs(profileId, dto);
    const template = this.templatesRepository.create({
      ...dto,
      profileId,
    });
    this.settleCollection(template);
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
      .leftJoinAndSelect('template.toAccount', 'toAccount')
      .leftJoinAndSelect('template.person', 'person')
      .where('template.profileId = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('template.archivedAt IS NULL');
    }

    qb.orderBy('template.createdAt', 'DESC');
    const [templates, usage] = await Promise.all([
      qb.getMany(),
      this.ledgerService.getUsage(profileId, 'template_id'),
    ]);
    for (const t of templates) {
      const used = usage.get(t.id);
      t.useCount = used?.count ?? 0;
      t.lastUsedAt = used ? new Date(used.lastUsedAt) : null;
    }
    return templates;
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
        toAccount: true,
        person: true,
      },
    });

    if (!template) {
      throw new NotFoundAppException(ErrorCode.TEMPLATE_NOT_FOUND);
    }

    // shortcut: counts every template's use to read one; add a filter if templates grow large.
    const used = (await this.ledgerService.getUsage(profileId, 'template_id')).get(id);
    template.useCount = used?.count ?? 0;
    template.lastUsedAt = used ? new Date(used.lastUsedAt) : null;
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
    this.settleCollection(template);
    // The relations loaded by findOne would override the FK columns on save; let the columns decide.
    template.toAccount = undefined;
    template.person = undefined;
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

  async unarchive(profileId: string, id: string): Promise<TemplateEntity> {
    const template = await this.findOne(profileId, id);
    template.archivedAt = null;
    return this.templatesRepository.save(template);
  }

  /**
   * Records one entry from a template: expense and income through POST /transactions, a gift
   * through the person's gift, a transfer between accounts. The entry keeps the template's id.
   */
  async execute(profileId: string, id: string, dto: ExecuteTemplateDto) {
    const template = await this.findOne(profileId, id);

    if (template.archivedAt) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_ARCHIVED_EXECUTE);
    }

    const profile = await this.profilesRepository.findOne({ where: { id: profileId } });
    if (!profile) {
      throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
    }

    const pick = <K extends keyof ExecuteTemplateDto & keyof TemplateEntity>(k: K) =>
      dto[k] !== undefined ? dto[k] : template[k];
    const amount = Number(pick('amount'));
    if (!amount || amount <= 0) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_AMOUNT_REQUIRED);
    }
    const accountId = pick('accountId');
    if (!accountId) {
      throw new BadRequestAppException(ErrorCode.TEMPLATE_ACCOUNT_REQUIRED);
    }
    const date = dto.date || new Date().toISOString();
    const description = dto.description ?? template.description ?? template.name;
    const labels = {
      categorySlug: pick('categorySlug') || null,
      tagSlugs: pick('tagSlugs') ?? [],
      placeId: pick('placeId') || null,
      collectionId:
        dto.collectionId !== undefined
          ? dto.collectionId
          : await this.policyCollection(profileId, template),
    };
    const fundId = pick('fundId') || undefined;
    const { manager } = this.templatesRepository;

    if (template.type === TransactionType.TRANSFER) {
      const toAccountId = pick('toAccountId');
      if (!toAccountId) throw new BadRequestAppException(ErrorCode.TEMPLATE_TO_ACCOUNT_REQUIRED);
      const r = await this.accountsTransactions.transfer(profileId, {
        fromAccountId: accountId,
        toAccountId,
        amount,
        date,
        description,
      });
      // One use: only the outgoing side carries the template, so the count stays right.
      await this.mark(manager, id, [r.outboundTransaction.id]);
      return this.label(profileId, r.outboundTransaction.id, labels);
    }

    if (template.type === TransactionType.GIFT) {
      const personId = pick('personId');
      if (!personId) throw new BadRequestAppException(ErrorCode.TEMPLATE_PERSON_REQUIRED);
      const gift = await this.peopleTransactions.gift(profileId, personId, {
        accountId,
        amount,
        direction: pick('received') ? GiftDirection.RECEIVED : GiftDirection.GIVEN,
        date,
        notes: description,
        fundId,
      });
      await this.mark(manager, id, [gift.id]);
      return this.label(profileId, gift.id, labels);
    }

    const created = await this.transactionsService.create(profileId, {
      type: template.type,
      amount,
      currency: template.currency || profile.currency,
      date,
      description,
      accountId,
      fundId,
      collectionId: labels.collectionId || undefined,
      placeId: labels.placeId || undefined,
      categorySlug: labels.categorySlug || undefined,
      tagSlugs: labels.tagSlugs,
    });
    await this.mark(manager, id, [created.id]);
    created.templateId = id;
    return created;
  }

  /** The collection a use falls into when the app does not choose one. */
  private async policyCollection(profileId: string, t: TemplateEntity) {
    if (t.collectionPolicy === 'specific') return t.collectionId ?? null;
    if (t.collectionPolicy === 'none') return null;
    const focus = await this.templatesRepository.manager.findOne(CollectionEntity, {
      where: { profileId, isFocus: true, archivedAt: IsNull() },
    });
    return focus?.id ?? null;
  }

  private mark(manager: EntityManager, templateId: string, ids: string[]) {
    return manager.update(TransactionEntity, ids, { templateId });
  }

  /** Gifts and transfers are created without labels; add them like Edit details does. */
  private label(
    profileId: string,
    id: string,
    l: {
      categorySlug: string | null;
      tagSlugs: string[];
      placeId: string | null;
      collectionId: string | null;
    },
  ) {
    return this.metadata.updateMetadata(profileId, id, {
      ...(l.categorySlug ? { categorySlug: l.categorySlug } : {}),
      ...(l.tagSlugs.length ? { tagSlugs: l.tagSlugs } : {}),
      ...(l.placeId ? { placeId: l.placeId } : {}),
      ...(l.collectionId ? { collectionId: l.collectionId } : {}),
    });
  }
}

const TEMPLATE_TYPES = [
  TransactionType.EXPENSE,
  TransactionType.INCOME,
  TransactionType.GIFT,
  TransactionType.TRANSFER,
];
