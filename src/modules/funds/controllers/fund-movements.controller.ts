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
import { DepositFundDto, TransferFundBalanceDto, WithdrawFundDto } from '../dto';
import { FundTransferDto } from '../dto/fund-transfer.dto';
import { FundReallocationService } from '../services/fund-reallocation.service';
import { FundsTransactionsService } from '../services/funds-transactions.service';

@ApiTags('Fund Movements')
@Controller('funds')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class FundMovementsController {
  constructor(
    private readonly fundsTransactionsService: FundsTransactionsService,
    private readonly fundReallocationService: FundReallocationService,
  ) {}

  @ApiOperation({ summary: 'Transfer balance between two logical funds' })
  @Post('transfer')
  async transferPurpose(@ActiveProfile() profileId: string, @Body() dto: TransferFundBalanceDto) {
    return this.fundsTransactionsService.transferPurpose(profileId, dto);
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
    return this.fundReallocationService.transfer(profileId, sourceFundId, dto);
  }

  @ApiOperation({ summary: 'Deposit money into a fund via a physical account' })
  @Post(':id/deposit')
  async deposit(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositFundDto,
  ) {
    return this.fundsTransactionsService.deposit(profileId, id, dto);
  }

  @ApiOperation({ summary: 'Withdraw/spend money from a fund via a physical account' })
  @Post(':id/withdraw')
  async withdraw(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WithdrawFundDto,
  ) {
    return this.fundsTransactionsService.withdraw(profileId, id, dto);
  }
}
