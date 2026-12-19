import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { CategoryEntity } from '../../../database/entities/category.entity';
import { CreateCategoryDto } from '../dto/create-category.dto';
import { QueryCategoriesDto } from '../dto/query-categories.dto';
import { UpdateCategoryDto } from '../dto/update-category.dto';
import { CategoriesService } from '../services/categories.service';

@ApiTags('Categories')
@Controller('categories')
@ProfileScoped()
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({
    summary: 'List categories accessible by active profile (system defaults + profile custom)',
  })
  @ApiResponse({ status: 200, description: 'List of accessible categories.' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QueryCategoriesDto,
  ): Promise<CategoryEntity[]> {
    return this.categoriesService.findAll(profileId, query);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get category details by slug' })
  @ApiResponse({ status: 200, description: 'Category details.' })
  async findBySlug(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<CategoryEntity> {
    return this.categoriesService.findBySlug(profileId, slug);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new custom category under active profile' })
  @ApiResponse({ status: 201, description: 'Category created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateCategoryDto,
  ): Promise<OperationResult<CategoryEntity>> {
    return operationResult(
      await this.categoriesService.create(profileId, dto),
      SuccessCode.CATEGORY_CREATED,
    );
  }

  @Patch(':slug')
  @ApiOperation({ summary: 'Update custom category details (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<OperationResult<CategoryEntity>> {
    return operationResult(
      await this.categoriesService.update(profileId, slug, dto),
      SuccessCode.CATEGORY_UPDATED,
    );
  }

  @Post(':slug/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a custom category (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<CategoryEntity>> {
    return operationResult(
      await this.categoriesService.archive(profileId, slug),
      SuccessCode.CATEGORY_ARCHIVED,
    );
  }

  @Post(':slug/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive a custom category (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<CategoryEntity>> {
    return operationResult(
      await this.categoriesService.unarchive(profileId, slug),
      SuccessCode.CATEGORY_UNARCHIVED,
    );
  }

  @Post(':slug/hide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hide a default category in the active profile' })
  @ApiResponse({ status: 200, description: 'Default category hidden in this profile.' })
  async hide(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<CategoryEntity>> {
    return operationResult(
      await this.categoriesService.setHidden(profileId, slug, true),
      SuccessCode.CATEGORY_HIDDEN,
    );
  }

  @Post(':slug/unhide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Show a hidden default category again in the active profile' })
  @ApiResponse({ status: 200, description: 'Default category shown again.' })
  async unhide(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<CategoryEntity>> {
    return operationResult(
      await this.categoriesService.setHidden(profileId, slug, false),
      SuccessCode.CATEGORY_SHOWN,
    );
  }

  @Delete(':slug')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a custom category (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category soft-deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<null>> {
    await this.categoriesService.delete(profileId, slug);
    return operationResult(null, SuccessCode.CATEGORY_DELETED);
  }
}
