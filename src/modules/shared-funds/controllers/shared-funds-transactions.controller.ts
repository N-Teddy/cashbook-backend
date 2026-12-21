import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { SharedFundContributionEntity } from '../../../database/entities/shared-fund-contribution.entity';
import {
  CreateContributionDto,
  RecordWithdrawalDto,
  RefundContributionDto,
  RefundContributorDto,
  SharedEntryLabelsDto,
} from '../dto';
import { SharedFundsTransactionsService } from '../services/shared-funds-transactions.service';

@ApiTags('Shared Fund Transactions')
@Controller('shared-funds')
@ProfileScoped()
export class SharedFundsTransactionsController {
  constructor(private readonly sharedFundsTransactionsService: SharedFundsTransactionsService) {}

  @Post(':id/contributions')
  @ApiOperation({ summary: 'Record a contribution to an open shared fund' })
  @ApiResponse({ status: 201, description: 'Contribution recorded successfully' })
  async addContribution(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateContributionDto,
  ): Promise<OperationResult<SharedFundContributionEntity>> {
    return operationResult(
      await this.sharedFundsTransactionsService.addContribution(profileId, id, dto),
      SuccessCode.SHARED_FUND_CONTRIBUTION_ADDED,
    );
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
  ): Promise<OperationResult<{ sharedFundId: string; amount: number }>> {
    return operationResult(
      await this.sharedFundsTransactionsService.recordWithdrawal(profileId, id, dto),
      SuccessCode.SHARED_FUND_WITHDRAWAL_RECORDED,
    );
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
  ): Promise<OperationResult<SharedFundContributionEntity>> {
    return operationResult(
      await this.sharedFundsTransactionsService.refundContribution(profileId, id, cid, dto),
      SuccessCode.SHARED_FUND_CONTRIBUTION_REFUNDED,
    );
  }

  @Patch(':id/contributions/:cid')
  @ApiOperation({ summary: 'Change the category, tags, place or collection of an entry' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiParam({ name: 'cid', description: 'Entry UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Entry updated' })
  async updateLabels(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('cid', ParseUUIDPipe) cid: string,
    @Body() dto: SharedEntryLabelsDto,
  ): Promise<OperationResult<SharedFundContributionEntity>> {
    return operationResult(
      await this.sharedFundsTransactionsService.updateLabels(profileId, id, cid, dto),
      SuccessCode.SHARED_FUND_ENTRY_UPDATED,
    );
  }

  @Post(':id/refunds')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Refund part or all of one contributor's money" })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Refund recorded' })
  async refundContributor(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundContributorDto,
  ): Promise<OperationResult<SharedFundContributionEntity>> {
    return operationResult(
      await this.sharedFundsTransactionsService.refundContributor(profileId, id, dto),
      SuccessCode.SHARED_FUND_CONTRIBUTION_REFUNDED,
    );
  }
}
