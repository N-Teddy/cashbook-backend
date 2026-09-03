import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TemplateEntity } from '../../database/entities/template.entity';
import { TransactionsService } from '../transactions/transactions.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { ExecuteTemplateDto } from './dto/execute-template.dto';
import { QueryTemplatesDto } from './dto/query-templates.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';

@Injectable()
export class TemplatesService {
  constructor(
    @InjectRepository(TemplateEntity)
    private readonly templatesRepository: Repository<TemplateEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profilesRepository: Repository<ProfileEntity>,
    private readonly transactionsService: TransactionsService,
  ) {}

  async create(profileId: string, dto: CreateTemplateDto): Promise<TemplateEntity> {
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

  async findOne(id: string, profileId: string): Promise<TemplateEntity> {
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
      throw new NotFoundException(`Template with ID "${id}" not found`);
    }

    return template;
  }

  async update(id: string, profileId: string, dto: UpdateTemplateDto): Promise<TemplateEntity> {
    const template = await this.findOne(id, profileId);

    if (template.archivedAt) {
      throw new BadRequestException('Cannot update an archived template');
    }

    Object.assign(template, dto);
    return this.templatesRepository.save(template);
  }

  async archive(id: string, profileId: string): Promise<TemplateEntity> {
    const template = await this.findOne(id, profileId);
    template.archivedAt = new Date();
    return this.templatesRepository.save(template);
  }

  async execute(id: string, profileId: string, dto: ExecuteTemplateDto) {
    const template = await this.findOne(id, profileId);

    if (template.archivedAt) {
      throw new BadRequestException('Cannot execute an archived template');
    }

    const profile = await this.profilesRepository.findOne({ where: { id: profileId } });
    if (!profile) {
      throw new NotFoundException(`Profile with ID "${profileId}" not found`);
    }

    const amount = dto.amount ?? template.amount;
    if (!amount || amount <= 0) {
      throw new BadRequestException(
        'Valid transaction amount must be provided either in template or execute payload',
      );
    }

    const accountId = dto.accountId ?? template.accountId;
    if (!accountId) {
      throw new BadRequestException(
        'Account ID must be provided either in template or execute payload',
      );
    }

    const transactionDto = {
      type: template.type,
      amount,
      currency: template.currency || profile.currency || 'USD',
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
