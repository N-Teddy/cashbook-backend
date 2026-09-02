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
import { SharedFundEntity } from '../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { CreateContributionDto } from './dto/create-contribution.dto';
import { CreateSharedFundDto } from './dto/create-shared-fund.dto';
import { PromoteContributorDto } from './dto/promote-contributor.dto';
import { QuerySharedFundsDto } from './dto/query-shared-funds.dto';
import { RecordWithdrawalDto } from './dto/record-withdrawal.dto';
import { UpdateContributorNameDto } from './dto/update-contributor-name.dto';
import { UpdateSharedFundDto } from './dto/update-shared-fund.dto';
import { SharedFundsService } from './shared-funds.service';

@ApiTags('Shared Funds')
@ApiBearerAuth('JWT-auth')
@ApiHeader({
  name: 'x-profile-id',
  description: 'Active profile context ID',
  required: true,
})
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@Controller('shared-funds')
export class SharedFundsController {
  constructor(private readonly sharedFundsService: SharedFundsService) {}

  @Get()
  @ApiOperation({ summary: 'List shared funds for active profile space' })
  @ApiResponse({ status: 200, description: 'List of shared funds' })
  async findAll(
    @ActiveProfile() profileId: string,
    @Query() query: QuerySharedFundsDto,
  ): Promise<SharedFundEntity[]> {
    return this.sharedFundsService.findAll(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get shared fund details, contributions and statistics' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund entity details' })
  @ApiResponse({ status: 404, description: 'Shared fund not found' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SharedFundEntity> {
    return this.sharedFundsService.findOne(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new multi-contributor shared fund pool' })
  @ApiResponse({ status: 201, description: 'Shared fund created successfully' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateSharedFundDto,
  ): Promise<SharedFundEntity> {
    return this.sharedFundsService.create(profileId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update shared fund details and status transitions' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid transition or closure balance non-zero error' })
  async update(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSharedFundDto,
  ): Promise<SharedFundEntity> {
    return this.sharedFundsService.update(profileId, id, dto);
  }

  @Post(':id/contributions')
  @ApiOperation({ summary: 'Record a contribution to an open shared fund' })
  @ApiResponse({ status: 201, description: 'Contribution recorded successfully' })
  async addContribution(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateContributionDto,
  ): Promise<SharedFundContributionEntity> {
    return this.sharedFundsService.addContribution(profileId, id, dto);
  }

  @Patch(':id/contributor-name')
  @ApiOperation({
    summary: 'Update display name for all temporary contribution records under a given name',
  })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Temporary contributor name updated across history' })
  async updateContributorName(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContributorNameDto,
  ): Promise<{ message: string; updatedCount: number }> {
    return this.sharedFundsService.updateContributorName(profileId, id, dto);
  }

  @Post(':id/promote-contributor')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Promote temporary contributor to registered profile user' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Contributor promoted successfully' })
  async promoteContributor(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PromoteContributorDto,
  ): Promise<{ message: string; promotedCount: number }> {
    return this.sharedFundsService.promoteContributor(profileId, id, dto);
  }

  @Post(':id/withdrawals')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record a withdrawal or expense from shared fund' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Withdrawal recorded successfully' })
  async recordWithdrawal(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordWithdrawalDto,
  ): Promise<{ message: string; sharedFundId: string; amount: number }> {
    return this.sharedFundsService.recordWithdrawal(profileId, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a shared fund (checks is_refundable lock)' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund cancelled' })
  @ApiResponse({
    status: 400,
    description: 'Cannot cancel non-refundable shared fund with refunds',
  })
  async cancel(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SharedFundEntity> {
    return this.sharedFundsService.cancel(profileId, id);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a shared fund' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund archived successfully' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SharedFundEntity> {
    return this.sharedFundsService.archive(profileId, id);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive a shared fund' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund unarchived successfully' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SharedFundEntity> {
    return this.sharedFundsService.unarchive(profileId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a shared fund' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Shared fund soft deleted' })
  async delete(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ message: string }> {
    return this.sharedFundsService.delete(profileId, id);
  }
}
