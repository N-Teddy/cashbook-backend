import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CategoryPurpose } from '../../../common/enums/category-purpose.enum';
import { CategoryType } from '../../../common/enums/category-type.enum';
import { CategoryEntity } from '../../../database/entities/category.entity';
import { TagEntity } from '../../../database/entities/tag.entity';

@Injectable()
export class CategoriesTagsSeederService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CategoriesTagsSeederService.name);

  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(TagEntity)
    private readonly tagRepository: Repository<TagEntity>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.seedDefaultCategories();
    await this.seedDefaultTags();
  }

  private async seedDefaultCategories(): Promise<void> {
    const defaultCategories: Partial<CategoryEntity>[] = [
      {
        slug: 'food',
        name: 'Food & Dining',
        type: CategoryType.OPTIONAL,
        icon: 'utensils',
        color: '#F56565',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'rent',
        name: 'Housing & Rent',
        type: CategoryType.FIXED,
        icon: 'home',
        color: '#4299E1',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'transportation',
        name: 'Transportation',
        type: CategoryType.OPTIONAL,
        icon: 'car',
        color: '#ED8936',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'utilities',
        name: 'Utilities',
        type: CategoryType.FIXED,
        icon: 'zap',
        color: '#ECC94B',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'salary',
        purpose: CategoryPurpose.INCOME,
        name: 'Salary',
        type: CategoryType.FIXED,
        icon: 'wallet',
        color: '#48BB78',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'medical',
        name: 'Healthcare & Medical',
        type: CategoryType.OPTIONAL,
        icon: 'heart-pulse',
        color: '#E53E3E',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'entertainment',
        name: 'Entertainment',
        type: CategoryType.OPTIONAL,
        icon: 'film',
        color: '#9F7AEA',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'shopping',
        name: 'Shopping',
        type: CategoryType.OPTIONAL,
        icon: 'shopping-bag',
        color: '#ED64A6',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'education',
        name: 'Education',
        type: CategoryType.OPTIONAL,
        icon: 'book',
        color: '#3182CE',
        profileId: null,
        syncStatus: 'synced',
      },
      {
        slug: 'investments',
        purpose: CategoryPurpose.BOTH,
        name: 'Investments',
        type: CategoryType.FIXED,
        icon: 'trending-up',
        color: '#38A169',
        profileId: null,
        syncStatus: 'synced',
      },
    ];

    for (const catData of defaultCategories) {
      if (!catData.slug) continue;
      const existing = await this.categoryRepository.findOne({
        where: { slug: catData.slug },
        withDeleted: true,
      });

      if (!existing) {
        const cat = this.categoryRepository.create(catData);
        await this.categoryRepository.save(cat);
        this.logger.log(`Seeded default category: ${catData.slug}`);
      } else if (catData.purpose && existing.purpose !== catData.purpose) {
        // Defaults seeded before categories had a purpose.
        await this.categoryRepository.update(existing.slug, { purpose: catData.purpose });
      }
    }
  }

  private async seedDefaultTags(): Promise<void> {
    const defaultTags: Partial<TagEntity>[] = [
      { slug: 'personal', name: 'Personal', profileId: null, syncStatus: 'synced' },
      { slug: 'business', name: 'Business', profileId: null, syncStatus: 'synced' },
      { slug: 'vacation', name: 'Vacation', profileId: null, syncStatus: 'synced' },
      { slug: 'family', name: 'Family', profileId: null, syncStatus: 'synced' },
      { slug: 'tax_deductible', name: 'Tax Deductible', profileId: null, syncStatus: 'synced' },
      { slug: 'urgent', name: 'Urgent', profileId: null, syncStatus: 'synced' },
    ];

    for (const tagData of defaultTags) {
      if (!tagData.slug) continue;
      const existing = await this.tagRepository.findOne({
        where: { slug: tagData.slug },
        withDeleted: true,
      });

      if (!existing) {
        const tag = this.tagRepository.create(tagData);
        await this.tagRepository.save(tag);
        this.logger.log(`Seeded default tag: ${tagData.slug}`);
      }
    }
  }
}
