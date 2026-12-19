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
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { operationResult } from '../../../common/interfaces/operation-result';
import { CreateTemplateDto } from '../dto/create-template.dto';
import { ExecuteTemplateDto } from '../dto/execute-template.dto';
import { QueryTemplatesDto } from '../dto/query-templates.dto';
import { UpdateTemplateDto } from '../dto/update-template.dto';
import { TemplatesService } from '../services/templates.service';

@ApiTags('Transaction Templates')
@Controller('templates')
@ProfileScoped()
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new transaction template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async create(@ActiveProfile() profileId: string, @Body() dto: CreateTemplateDto) {
    return operationResult(
      await this.templatesService.create(profileId, dto),
      SuccessCode.TEMPLATE_CREATED,
    );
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
    return this.templatesService.findOne(profileId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a template' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return operationResult(
      await this.templatesService.update(profileId, id, dto),
      SuccessCode.TEMPLATE_UPDATED,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Archive a template' })
  async archive(@ActiveProfile() profileId: string, @Param('id', ParseUUIDPipe) id: string) {
    return operationResult(
      await this.templatesService.archive(profileId, id),
      SuccessCode.TEMPLATE_ARCHIVED,
    );
  }

  @Post(':id/unarchive')
  @ApiOperation({ summary: 'Restore an archived template' })
  async unarchive(@ActiveProfile() profileId: string, @Param('id', ParseUUIDPipe) id: string) {
    return operationResult(
      await this.templatesService.unarchive(profileId, id),
      SuccessCode.TEMPLATE_RESTORED,
    );
  }

  @Post(':id/execute')
  @ApiOperation({ summary: 'Execute a template to create a new transaction' })
  @ApiResponse({ status: 201, description: 'Transaction generated from template successfully' })
  async execute(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExecuteTemplateDto,
  ) {
    return operationResult(
      await this.templatesService.execute(profileId, id, dto),
      SuccessCode.TEMPLATE_EXECUTED,
    );
  }
}
