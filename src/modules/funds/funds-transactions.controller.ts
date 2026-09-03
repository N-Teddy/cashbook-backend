import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../common/guards/profile-context.guard';
import { DepositFundDto, TransferFundBalanceDto, WithdrawFundDto } from './dto';
import { FundsTransactionsService } from './funds-transactions.service';

@ApiTags('Funds Transactions')
@ApiBearerAuth()
@Controller('funds')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
export class FundsTransactionsController {
  constructor(private readonly fundsTransactionsService: FundsTransactionsService) {}

  @ApiOperation({ summary: 'Transfer balance between two logical funds' })
  @Post('transfer')
  async transferPurpose(@ActiveProfile() profileId: string, @Body() dto: TransferFundBalanceDto) {
    return this.fundsTransactionsService.transferPurpose(profileId, dto);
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

  @ApiOperation({ summary: 'Get fund statement and physical account allocation breakdown' })
  @Get(':id/statement')
  async getStatement(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.fundsTransactionsService.getFundStatement(profileId, id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }
}
