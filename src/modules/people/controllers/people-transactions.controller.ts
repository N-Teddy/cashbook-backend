import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { TransactionEntity } from '../../../database/entities';
import { QueryTransactionsDto } from '../../transactions/dto';
import {
  BorrowMoneyDto,
  LendMoneyDto,
  RecordGiftDto,
  RecordRepaymentDto,
  WriteOffDebtDto,
} from '../dto';
import { PeopleTransactionsService } from '../services/people-transactions.service';

@ApiTags('People Debts & Gifts')
@Controller('people')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class PeopleTransactionsController {
  constructor(private readonly peopleTransactionsService: PeopleTransactionsService) {}

  @Post(':id/lend')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Lend money to a contact' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 201, description: 'Lend transaction recorded successfully.' })
  async lend(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) personId: string,
    @Body() dto: LendMoneyDto,
  ): Promise<TransactionEntity> {
    return this.peopleTransactionsService.lend(profileId, personId, dto);
  }

  @Post(':id/borrow')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Borrow money from a contact' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 201, description: 'Borrow transaction recorded successfully.' })
  async borrow(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) personId: string,
    @Body() dto: BorrowMoneyDto,
  ): Promise<TransactionEntity> {
    return this.peopleTransactionsService.borrow(profileId, personId, dto);
  }

  @Post(':id/repay')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record debt repayment for a contact' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 201, description: 'Repayment transaction recorded successfully.' })
  async repay(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) personId: string,
    @Body() dto: RecordRepaymentDto,
  ): Promise<TransactionEntity> {
    return this.peopleTransactionsService.repay(profileId, personId, dto);
  }

  @Post(':id/gift')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record a financial gift given to or received from a contact' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 201, description: 'Gift transaction recorded successfully.' })
  async gift(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) personId: string,
    @Body() dto: RecordGiftDto,
  ): Promise<TransactionEntity> {
    return this.peopleTransactionsService.gift(profileId, personId, dto);
  }

  @Post(':id/write-off')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Forgive or write off net debt for a contact' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 201, description: 'Debt write-off recorded successfully.' })
  async writeOff(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) personId: string,
    @Body() dto: WriteOffDebtDto,
  ): Promise<TransactionEntity> {
    return this.peopleTransactionsService.writeOff(profileId, personId, dto);
  }

  @Get(':id/transactions')
  @ApiOperation({ summary: 'Get transaction history for a specific contact' })
  @ApiParam({ name: 'id', description: 'Person UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Paginated transactions history.' })
  async getPersonTransactions(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) personId: string,
    @Query() query: QueryTransactionsDto,
  ) {
    return this.peopleTransactionsService.getPersonTransactions(profileId, personId, query);
  }
}
