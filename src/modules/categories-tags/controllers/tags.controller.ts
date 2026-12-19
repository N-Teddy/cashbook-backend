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
import { TagEntity } from '../../../database/entities/tag.entity';
import { CreateTagDto } from '../dto/create-tag.dto';
import { QueryTagsDto } from '../dto/query-tags.dto';
import { UpdateTagDto } from '../dto/update-tag.dto';
import { TagsService } from '../services/tags.service';

@ApiTags('Tags')
@Controller('tags')
@ProfileScoped()
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Get()
  @ApiOperation({
    summary: 'List tags accessible by active profile (system defaults + profile custom)',
  })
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
  ): Promise<OperationResult<TagEntity>> {
    return operationResult(await this.tagsService.create(profileId, dto), SuccessCode.TAG_CREATED);
  }

  @Patch(':slug')
  @ApiOperation({ summary: 'Update custom tag details (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
    @Body() dto: UpdateTagDto,
  ): Promise<OperationResult<TagEntity>> {
    return operationResult(
      await this.tagsService.update(profileId, slug, dto),
      SuccessCode.TAG_UPDATED,
    );
  }

  @Post(':slug/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a custom tag (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<TagEntity>> {
    return operationResult(
      await this.tagsService.archive(profileId, slug),
      SuccessCode.TAG_ARCHIVED,
    );
  }

  @Post(':slug/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive a custom tag (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<TagEntity>> {
    return operationResult(
      await this.tagsService.unarchive(profileId, slug),
      SuccessCode.TAG_UNARCHIVED,
    );
  }

  @Post(':slug/hide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hide a default tag in the active profile' })
  @ApiResponse({ status: 200, description: 'Default tag hidden in this profile.' })
  async hide(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<TagEntity>> {
    return operationResult(
      await this.tagsService.setHidden(profileId, slug, true),
      SuccessCode.TAG_HIDDEN,
    );
  }

  @Post(':slug/unhide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Show a hidden default tag again in the active profile' })
  @ApiResponse({ status: 200, description: 'Default tag shown again.' })
  async unhide(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<TagEntity>> {
    return operationResult(
      await this.tagsService.setHidden(profileId, slug, false),
      SuccessCode.TAG_SHOWN,
    );
  }

  @Delete(':slug')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a custom tag (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag soft-deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('slug') slug: string,
  ): Promise<OperationResult<null>> {
    await this.tagsService.delete(profileId, slug);
    return operationResult(null, SuccessCode.TAG_DELETED);
  }
}
