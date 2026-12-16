import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoryEntity } from '../../database/entities/category.entity';
import { CategoryShareEntity } from '../../database/entities/category-share.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TagEntity } from '../../database/entities/tag.entity';
import { TagShareEntity } from '../../database/entities/tag-share.entity';
import { CategoriesController } from './controllers/categories.controller';
import { CategorySharingController } from './controllers/category-sharing.controller';
import { TagSharingController } from './controllers/tag-sharing.controller';
import { TagsController } from './controllers/tags.controller';
import { CategoriesService } from './services/categories.service';
import { CategoriesTagsSeederService } from './services/categories-tags-seeder.service';
import { CategorySharingService } from './services/category-sharing.service';
import { TagSharingService } from './services/tag-sharing.service';
import { TagsService } from './services/tags.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CategoryEntity,
      CategoryShareEntity,
      TagEntity,
      TagShareEntity,
      ProfileEntity,
    ]),
  ],
  controllers: [
    CategoriesController,
    CategorySharingController,
    TagsController,
    TagSharingController,
  ],
  providers: [
    CategoriesService,
    CategorySharingService,
    TagsService,
    TagSharingService,
    CategoriesTagsSeederService,
  ],
  exports: [CategoriesService, CategorySharingService, TagsService, TagSharingService],
})
export class CategoriesTagsModule {}
