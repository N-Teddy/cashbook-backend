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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../common/decorators/active-profile.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../common/guards/profile-context.guard';
import { CategoryEntity } from '../../database/entities/category.entity';
import { CategoryShareEntity } from '../../database/entities/category-share.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { QueryCategoriesDto } from './dto/query-categories.dto';
import { ShareEntityDto } from './dto/share-entity.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@ApiTags('Categories')
@Controller('categories')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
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
  ): Promise<CategoryEntity> {
    return this.categoriesService.create(profileId, dto);
  }

  @Patch(':slug')
  @ApiOperation({ summary: 'Update custom category details (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<CategoryEntity> {
    return this.categoriesService.update(profileId, slug, dto);
  }

  @Post(':slug/share')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Share custom category by cloning into target profile spaces (Owner only)',
  })
  @ApiResponse({ status: 200, description: 'Category cloned into target profile spaces.' })
  async share(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
    @Body() dto: ShareEntityDto,
  ): Promise<CategoryShareEntity[]> {
    return this.categoriesService.share(user.id, ownerProfileId, slug, dto);
  }

  @Get(':slug/shares')
  @ApiOperation({ summary: 'List profiles this category is shared with (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category share list.' })
  async getShares(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
  ): Promise<CategoryShareEntity[]> {
    return this.categoriesService.getShares(user.id, ownerProfileId, slug);
  }

  @Post(':slug/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a custom category (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<CategoryEntity> {
    return this.categoriesService.archive(profileId, slug);
  }

  @Post(':slug/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive a custom category (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<CategoryEntity> {
    return this.categoriesService.unarchive(profileId, slug);
  }

  @Delete(':slug')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a custom category (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category soft-deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<{ message: string }> {
    return this.categoriesService.delete(profileId, slug);
  }
}
