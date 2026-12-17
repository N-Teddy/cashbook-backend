import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { operationResult } from '../../../common/interfaces/operation-result';
import { QueryTransactionsDto } from '../../transactions/dto/query-transactions.dto';
import { ReconcileAccountDto, TransferFundsDto } from '../dto';
import { AccountsTransactionsService } from '../services/accounts-transactions.service';

@ApiTags('Account Transfers & Statements')
@Controller('accounts')
@ProfileScoped()
export class AccountsTransactionsController {
  constructor(private readonly accountsTransactionsService: AccountsTransactionsService) {}

  @Post('transfer')
  async transfer(@ActiveProfile() profileId: string, @Body() dto: TransferFundsDto) {
    return operationResult(
      await this.accountsTransactionsService.transfer(profileId, dto),
      SuccessCode.ACCOUNT_TRANSFER_COMPLETED,
    );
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
