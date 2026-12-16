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
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { PersonEntity } from '../../../database/entities/person.entity';
import { CreatePersonDto } from '../dto/create-person.dto';
import { QueryPeopleDto } from '../dto/query-people.dto';
import { UpdatePersonDto } from '../dto/update-person.dto';
import { PeopleService, PersonDebtSummary } from '../services/people.service';

@ApiTags('People')
@Controller('people')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class PeopleController {
  constructor(private readonly peopleService: PeopleService) {}

  @Get()
  @ApiOperation({ summary: 'List people belonging to active profile' })
  @ApiResponse({ status: 200, description: 'List of people.' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QueryPeopleDto,
  ): Promise<PersonEntity[]> {
    return this.peopleService.findAll(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get person details by ID' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Person details.' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonEntity> {
    return this.peopleService.findOne(profileId, id);
  }

  @Get(':id/debt-summary')
  @ApiOperation({ summary: 'Get person net debt balance summary' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Person debt summary.' })
  async getDebtSummary(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonDebtSummary> {
    return this.peopleService.getDebtSummary(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new person' })
  @ApiResponse({ status: 201, description: 'Person created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreatePersonDto,
  ): Promise<PersonEntity> {
    return this.peopleService.create(profileId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update person details' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Person updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonDto,
  ): Promise<PersonEntity> {
    return this.peopleService.update(profileId, id, dto);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive person' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Person archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonEntity> {
    return this.peopleService.archive(profileId, id);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive person' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Person unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonEntity> {
    return this.peopleService.unarchive(profileId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete person' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Person soft deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ message: string }> {
    return this.peopleService.delete(profileId, id);
  }

  @Post(':id/image')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload image/avatar for person' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({ status: 200, description: 'Person image uploaded successfully.' })
  async uploadImage(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<PersonEntity> {
    return this.peopleService.uploadImage(profileId, id, file);
  }
}
