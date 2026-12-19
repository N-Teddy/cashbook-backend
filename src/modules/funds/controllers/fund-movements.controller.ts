import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { DepositFundDto, MoveFundCashDto, TransferFundBalanceDto, WithdrawFundDto } from '../dto';
import { FundTransferDto } from '../dto/fund-transfer.dto';
import { FundReallocationService } from '../services/fund-reallocation.service';
import { FundsTransactionsService } from '../services/funds-transactions.service';

@ApiTags('Fund Movements')
@Controller('funds')
@ProfileScoped()
export class FundMovementsController {
  constructor(
    private readonly fundsTransactionsService: FundsTransactionsService,
    private readonly fundReallocationService: FundReallocationService,
  ) {}

  @ApiOperation({ summary: 'Transfer balance between two logical funds' })
  @Post('transfer')
  async transferPurpose(@ActiveProfile() profileId: string, @Body() dto: TransferFundBalanceDto) {
    return operationResult(
      await this.fundsTransactionsService.transferPurpose(profileId, dto),
      SuccessCode.FUND_TRANSFER_COMPLETED,
    );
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
  ): Promise<OperationResult<{ sourceFundId: string; targetFundId: string; amount: number }>> {
    return operationResult(
      await this.fundReallocationService.transfer(profileId, sourceFundId, dto),
      SuccessCode.FUND_TRANSFER_COMPLETED,
    );
  }

  @ApiOperation({ summary: 'Set aside cash no fund holds, from one account, in this fund' })
  @Post(':id/allocate')
  async allocate(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveFundCashDto,
  ) {
    return operationResult(
      await this.fundsTransactionsService.moveUnassigned(profileId, id, dto, 'in'),
      SuccessCode.FUND_ALLOCATED,
    );
  }

  @ApiOperation({ summary: 'Release fund money in one account back to unallocated cash' })
  @Post(':id/release')
  async release(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveFundCashDto,
  ) {
    return operationResult(
      await this.fundsTransactionsService.moveUnassigned(profileId, id, dto, 'out'),
      SuccessCode.FUND_RELEASED,
    );
  }

  @ApiOperation({ summary: 'Deposit money into a fund via a physical account' })
  @Post(':id/deposit')
  async deposit(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositFundDto,
  ) {
    return operationResult(
      await this.fundsTransactionsService.deposit(profileId, id, dto),
      SuccessCode.FUND_DEPOSIT_COMPLETED,
    );
  }

  @ApiOperation({ summary: 'Withdraw/spend money from a fund via a physical account' })
  @Post(':id/withdraw')
  async withdraw(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WithdrawFundDto,
  ) {
    return operationResult(
      await this.fundsTransactionsService.withdraw(profileId, id, dto),
      SuccessCode.FUND_WITHDRAWAL_COMPLETED,
    );
  }
}
