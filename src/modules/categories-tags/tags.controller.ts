import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { TagsService } from './tags.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../common/guards/profile-context.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ActiveProfile } from '../../common/decorators/active-profile.decorator';
import { UserEntity } from '../../database/entities/user.entity';
import { TagEntity } from '../../database/entities/tag.entity';
import { TagShareEntity } from '../../database/entities/tag-share.entity';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { QueryTagsDto } from './dto/query-tags.dto';
import { ShareEntityDto } from './dto/share-entity.dto';

@ApiTags('Tags')
@Controller('tags')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Get()
  @ApiOperation({ summary: 'List tags accessible by active profile (system defaults + profile custom)' })
  @ApiResponse({ status: 200, description: 'List of accessible tags.' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QueryTagsDto,
  ): Promise<TagEntity[]> {
    return this.tagsService.findAll(profileId, query);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get tag details by slug' })
  @ApiResponse({ status: 200, description: 'Tag details.' })
  async findBySlug(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<TagEntity> {
    return this.tagsService.findBySlug(profileId, slug);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new custom tag under active profile' })
  @ApiResponse({ status: 201, description: 'Tag created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateTagDto,
  ): Promise<TagEntity> {
    return this.tagsService.create(profileId, dto);
  }

  @Patch(':slug')
  @ApiOperation({ summary: 'Update custom tag details (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
    @Body() dto: UpdateTagDto,
  ): Promise<TagEntity> {
    return this.tagsService.update(profileId, slug, dto);
  }

  @Post(':slug/share')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Share custom tag by cloning into target profile spaces (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag cloned into target profile spaces.' })
  async share(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
    @Body() dto: ShareEntityDto,
  ): Promise<TagShareEntity[]> {
    return this.tagsService.share(user.id, ownerProfileId, slug, dto);
  }

  @Get(':slug/shares')
  @ApiOperation({ summary: 'List profiles this tag is shared with (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag share list.' })
  async getShares(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
  ): Promise<TagShareEntity[]> {
    return this.tagsService.getShares(user.id, ownerProfileId, slug);
  }

  @Post(':slug/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a custom tag (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<TagEntity> {
    return this.tagsService.archive(profileId, slug);
  }

  @Post(':slug/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive a custom tag (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<TagEntity> {
    return this.tagsService.unarchive(profileId, slug);
  }

  @Delete(':slug')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a custom tag (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag soft-deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<{ message: string }> {
    return this.tagsService.delete(profileId, slug);
  }
}
