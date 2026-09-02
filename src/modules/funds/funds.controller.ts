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
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ActiveProfile } from '../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../common/guards/profile-context.guard';
import { FundEntity } from '../../database/entities/fund.entity';
import { CreateFundDto } from './dto/create-fund.dto';
import { FundTransferDto } from './dto/fund-transfer.dto';
import { QueryFundsDto } from './dto/query-funds.dto';
import { UpdateFundDto } from './dto/update-fund.dto';
import { FundsService } from './funds.service';

@ApiTags('Logical Funds')
@Controller('funds')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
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

  @Get(':id/breakdown')
  @ApiOperation({ summary: 'Get physical account breakdown for a logical fund' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Physical account distribution breakdown.' })
  async getPhysicalAccountBreakdown(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{
    fundId: string;
    totalAllocated: number;
    accountBreakdown: Array<{ accountId: string; accountName: string; allocatedAmount: number }>;
  }> {
    return this.fundsService.getPhysicalAccountBreakdown(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new logical fund' })
  @ApiResponse({ status: 201, description: 'Logical fund created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateFundDto,
  ): Promise<FundEntity> {
    return this.fundsService.create(profileId, dto);
  }

  @Post(':id/transfer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Perform a purpose transfer to reallocate balance between logical funds',
  })
  @ApiParam({ name: 'id', description: 'Source Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Purpose transfer completed successfully.' })
  async transfer(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) sourceFundId: string,
    @Body() dto: FundTransferDto,
  ): Promise<{ message: string; sourceFundId: string; targetFundId: string; amount: number }> {
    return this.fundsService.transfer(profileId, sourceFundId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update logical fund details' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund updated successfully.' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFundDto,
  ): Promise<FundEntity> {
    return this.fundsService.update(profileId, id, dto);
  }

  @Post(':id/default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set logical fund as default for active profile' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund set as default successfully.' })
  async setDefault(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FundEntity> {
    return this.fundsService.setDefault(profileId, id);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive logical fund (Requires zero balance)' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FundEntity> {
    return this.fundsService.archive(profileId, id);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive logical fund' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FundEntity> {
    return this.fundsService.unarchive(profileId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete logical fund (Requires zero balance)' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Logical fund deleted successfully.' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ message: string }> {
    return this.fundsService.delete(profileId, id);
  }
}
