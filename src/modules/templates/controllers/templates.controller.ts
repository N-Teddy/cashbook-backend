import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { CreateTemplateDto } from '../dto/create-template.dto';
import { ExecuteTemplateDto } from '../dto/execute-template.dto';
import { QueryTemplatesDto } from '../dto/query-templates.dto';
import { UpdateTemplateDto } from '../dto/update-template.dto';
import { TemplatesService } from '../services/templates.service';

@ApiTags('Transaction Templates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
@Controller('templates')
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new transaction template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  create(@ActiveProfile() profileId: string, @Body() dto: CreateTemplateDto) {
    return this.templatesService.create(profileId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all transaction templates for the active profile' })
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  findAll(@ActiveProfile() profileId: string, @Query() query: QueryTemplatesDto) {
    return this.templatesService.findAll(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get template details by ID' })
  findOne(@ActiveProfile() profileId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.templatesService.findOne(id, profileId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a template' })
  update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.templatesService.update(id, profileId, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Archive a template' })
  archive(@ActiveProfile() profileId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.templatesService.archive(id, profileId);
  }

  @Post(':id/execute')
  @ApiOperation({ summary: 'Execute a template to create a new transaction' })
  @ApiResponse({ status: 201, description: 'Transaction generated from template successfully' })
  execute(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExecuteTemplateDto,
  ) {
    return this.templatesService.execute(id, profileId, dto);
  }
}
