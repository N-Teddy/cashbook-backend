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
import { FundEntity } from '../../../database/entities/fund.entity';
import { CreateFundDto } from '../dto/create-fund.dto';
import { QueryFundsDto } from '../dto/query-funds.dto';
import { UpdateFundDto } from '../dto/update-fund.dto';
import { FundsService } from '../services/funds.service';

@ApiTags('Funds')
@Controller('funds')
@ProfileScoped()
export class FundsController {
  constructor(private readonly fundsService: FundsService) {}

  @Get()
  @ApiOperation({ summary: 'List logical funds for active profile' })
  @ApiResponse({ status: 200, description: 'List of logical funds.' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QueryFundsDto,
  ): Promise<FundEntity[]> {
    return this.fundsService.findAll(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get logical fund details by ID' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund details.' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FundEntity> {
    return this.fundsService.findOne(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new logical fund' })
  @ApiResponse({ status: 201, description: 'Logical fund created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateFundDto,
  ): Promise<OperationResult<FundEntity>> {
    return operationResult(
      await this.fundsService.create(profileId, dto),
      SuccessCode.FUND_CREATED,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update logical fund details' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFundDto,
  ): Promise<OperationResult<FundEntity>> {
    return operationResult(
      await this.fundsService.update(profileId, id, dto),
      SuccessCode.FUND_UPDATED,
    );
  }

  @Post(':id/default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set logical fund as default for active profile' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund set as default successfully.' })
  async setDefault(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<FundEntity>> {
    return operationResult(
      await this.fundsService.setDefault(profileId, id),
      SuccessCode.FUND_SET_AS_DEFAULT,
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive logical fund (Requires zero balance)' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<FundEntity>> {
    return operationResult(
      await this.fundsService.archive(profileId, id),
      SuccessCode.FUND_ARCHIVED,
    );
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive logical fund' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<FundEntity>> {
    return operationResult(
      await this.fundsService.unarchive(profileId, id),
      SuccessCode.FUND_UNARCHIVED,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete logical fund (Requires zero balance)' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<null>> {
    await this.fundsService.delete(profileId, id);
    return operationResult(null, SuccessCode.FUND_DELETED);
  }
}
