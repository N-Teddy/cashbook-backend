import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoryEntity } from '../../database/entities/category.entity';
import { CategoryShareEntity } from '../../database/entities/category-share.entity';
import { TagEntity } from '../../database/entities/tag.entity';
import { TagShareEntity } from '../../database/entities/tag-share.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { CategoriesService } from './categories.service';
import { TagsService } from './tags.service';
import { CategoriesTagsSeederService } from './categories-tags-seeder.service';
import { CategoriesController } from './categories.controller';
import { TagsController } from './tags.controller';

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
  controllers: [CategoriesController, TagsController],
  providers: [CategoriesService, TagsService, CategoriesTagsSeederService],
  exports: [CategoriesService, TagsService],
})
export class CategoriesTagsModule {}
