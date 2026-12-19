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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { PlaceEntity } from '../../../database/entities/place.entity';
import { CreatePlaceDto } from '../dto/create-place.dto';
import { QueryPlacesDto } from '../dto/query-places.dto';
import { SummaryQueryDto } from '../dto/summary-query.dto';
import { UpdatePlaceDto } from '../dto/update-place.dto';
import { PlacesService } from '../services/places.service';

@ApiTags('Places')
@Controller('places')
@ProfileScoped()
export class PlacesController {
  constructor(private readonly placesService: PlacesService) {}

  @Get()
  @ApiOperation({ summary: 'List places belonging to active profile' })
  @ApiResponse({ status: 200, description: 'List of places.' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QueryPlacesDto,
  ): Promise<PlaceEntity[]> {
    return this.placesService.findAll(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get place details by ID' })
  @ApiParam({ name: 'id', description: 'Place UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Place details.' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PlaceEntity> {
    return this.placesService.findOne(profileId, id);
  }

  @Get(':id/summary')
  @ApiOperation({ summary: 'Get financial summary and metrics for a place' })
  @ApiParam({ name: 'id', description: 'Place UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Place financial summary.' })
  async getSummary(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() range: SummaryQueryDto,
  ) {
    return this.placesService.getSummary(profileId, id, range);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new place' })
  @ApiResponse({ status: 201, description: 'Place created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreatePlaceDto,
  ): Promise<OperationResult<PlaceEntity>> {
    return operationResult(
      await this.placesService.create(profileId, dto),
      SuccessCode.PLACE_CREATED,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update place details' })
  @ApiParam({ name: 'id', description: 'Place UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Place updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlaceDto,
  ): Promise<OperationResult<PlaceEntity>> {
    return operationResult(
      await this.placesService.update(profileId, id, dto),
      SuccessCode.PLACE_UPDATED,
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive place' })
  @ApiParam({ name: 'id', description: 'Place UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Place archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<PlaceEntity>> {
    return operationResult(
      await this.placesService.archive(profileId, id),
      SuccessCode.PLACE_ARCHIVED,
    );
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive place' })
  @ApiParam({ name: 'id', description: 'Place UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Place unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<PlaceEntity>> {
    return operationResult(
      await this.placesService.unarchive(profileId, id),
      SuccessCode.PLACE_UNARCHIVED,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete place' })
  @ApiParam({ name: 'id', description: 'Place UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Place soft deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<null>> {
    await this.placesService.delete(profileId, id);
    return operationResult(null, SuccessCode.PLACE_DELETED);
  }

  @Post(':id/image')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload image for place' })
  @ApiParam({ name: 'id', description: 'Place UUID', type: 'string' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({ status: 200, description: 'Place image uploaded successfully.' })
  async uploadImage(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<OperationResult<PlaceEntity>> {
    return operationResult(
      await this.placesService.uploadImage(profileId, id, file),
      SuccessCode.PLACE_IMAGE_UPLOADED,
    );
  }
}
