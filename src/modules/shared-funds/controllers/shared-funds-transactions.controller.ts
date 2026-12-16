import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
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
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { SharedFundContributionEntity } from '../../../database/entities/shared-fund-contribution.entity';
import { CreateContributionDto, RecordWithdrawalDto, RefundContributionDto } from '../dto';
import { SharedFundsTransactionsService } from '../services/shared-funds-transactions.service';

@ApiTags('Shared Fund Transactions')
@ApiBearerAuth('JWT-auth')
@ApiHeader({
  name: 'x-profile-id',
  description: 'Active profile context ID',
  required: true,
})
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@Controller('shared-funds')
export class SharedFundsTransactionsController {
  constructor(private readonly sharedFundsTransactionsService: SharedFundsTransactionsService) {}

  @Post(':id/contributions')
  @ApiOperation({ summary: 'Record a contribution to an open shared fund' })
  @ApiResponse({ status: 201, description: 'Contribution recorded successfully' })
  async addContribution(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateContributionDto,
  ): Promise<SharedFundContributionEntity> {
    return this.sharedFundsTransactionsService.addContribution(profileId, id, dto);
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
    return this.sharedFundsTransactionsService.recordWithdrawal(profileId, id, dto);
  }

  @Post(':id/contributions/:cid/refund')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Issue an individual refund for a specific contribution (UC-410)' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiParam({ name: 'cid', description: 'Contribution UUID to refund', type: 'string' })
  @ApiResponse({ status: 200, description: 'Contribution refunded successfully' })
  async refundContribution(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('cid', ParseUUIDPipe) cid: string,
    @Body() dto: RefundContributionDto,
  ): Promise<SharedFundContributionEntity> {
    return this.sharedFundsTransactionsService.refundContribution(profileId, id, cid, dto);
  }
}
