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
import { ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { QueryTransactionsDto } from '../../transactions/dto/query-transactions.dto';
import { ReconcileAccountDto, TransferFundsDto } from '../dto';
import { AccountsTransactionsService } from '../services/accounts-transactions.service';

@ApiTags('Account Transfers & Statements')
@Controller('accounts')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
export class AccountsTransactionsController {
  constructor(private readonly accountsTransactionsService: AccountsTransactionsService) {}

  @Post('transfer')
  async transfer(@ActiveProfile() profileId: string, @Body() dto: TransferFundsDto) {
    return this.accountsTransactionsService.transfer(profileId, dto);
  }

  @Post(':id/reconcile')
  async reconcile(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReconcileAccountDto,
  ) {
    return this.accountsTransactionsService.reconcile(profileId, id, dto);
  }

  @Get(':id/statement')
  async getStatement(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryTransactionsDto,
  ) {
    return this.accountsTransactionsService.getAccountStatement(profileId, id, query);
  }
}
