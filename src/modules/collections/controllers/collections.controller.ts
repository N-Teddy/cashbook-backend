import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { CollectionEntity } from '../../../database/entities/collection.entity';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CreateCollectionDto } from '../dto/create-collection.dto';
import { QueryCollectionsDto } from '../dto/query-collections.dto';
import { UpdateCollectionDto } from '../dto/update-collection.dto';
import { CollectionsService } from '../services/collections.service';

@ApiTags('Collections')
@Controller('collections')
@ProfileScoped()
export class CollectionsController {
  constructor(
    private readonly collectionsService: CollectionsService,
    private readonly ledgerService: LedgerService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List collections belonging to active profile' })
  @ApiResponse({ status: 200, description: 'List of collections.' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QueryCollectionsDto,
  ): Promise<CollectionEntity[]> {
    return this.collectionsService.findAll(profileId, query);
  }

  @Get('focus')
  @ApiOperation({ summary: 'Get currently active focus collection (Focus Mode)' })
  @ApiResponse({ status: 200, description: 'Active focus collection or null.' })
  async findActiveFocus(@ActiveProfile() profileId: string): Promise<CollectionEntity | null> {
    return this.collectionsService.findActiveFocus(profileId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get collection details by ID' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Collection details.' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CollectionEntity> {
    return this.collectionsService.findOne(profileId, id);
  }

  @Get(':id/summary')
  @ApiOperation({ summary: 'Get financial summary for collection' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Financial summary of collection.' })
  async getSummary(@ActiveProfile() profileId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.ledgerService.getCollectionSummary(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new collection/event' })
  @ApiResponse({ status: 201, description: 'Collection created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateCollectionDto,
  ): Promise<OperationResult<CollectionEntity>> {
    return operationResult(
      await this.collectionsService.create(profileId, dto),
      SuccessCode.COLLECTION_CREATED,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update collection details' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Collection updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCollectionDto,
  ): Promise<OperationResult<CollectionEntity>> {
    return operationResult(
      await this.collectionsService.update(profileId, id, dto),
      SuccessCode.COLLECTION_UPDATED,
    );
  }

  @Post(':id/focus')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set collection as Active Focus Collection (Focus Mode)' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Collection set as active focus successfully.' })
  async setFocus(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<CollectionEntity>> {
    return operationResult(
      await this.collectionsService.setFocus(profileId, id),
      SuccessCode.COLLECTION_FOCUSED,
    );
  }

  @Post(':id/unfocus')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unset active focus state on collection' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Collection active focus state cleared.' })
  async unsetFocus(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<CollectionEntity>> {
    return operationResult(
      await this.collectionsService.unsetFocus(profileId, id),
      SuccessCode.COLLECTION_UNFOCUSED,
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive collection' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Collection archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<CollectionEntity>> {
    return operationResult(
      await this.collectionsService.archive(profileId, id),
      SuccessCode.COLLECTION_ARCHIVED,
    );
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive collection' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Collection unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<CollectionEntity>> {
    return operationResult(
      await this.collectionsService.unarchive(profileId, id),
      SuccessCode.COLLECTION_UNARCHIVED,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete collection' })
  @ApiParam({ name: 'id', description: 'Collection UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Collection soft deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<null>> {
    await this.collectionsService.delete(profileId, id);
    return operationResult(null, SuccessCode.COLLECTION_DELETED);
  }
}
