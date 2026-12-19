import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { CreateTransactionDto, QueryTransactionsDto } from '../dto';
import { TransactionQueryService } from '../services/transaction-query.service';
import { TransactionsService } from '../services/transactions.service';

@ApiTags('Transactions')
@Controller('transactions')
@ProfileScoped()
export class TransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly transactionQueryService: TransactionQueryService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List transactions with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated list of transactions.' })
  async findAll(@ActiveProfile() profileId: string, @Query() query: QueryTransactionsDto) {
    return this.transactionQueryService.findAll(profileId, query);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Count, income and expense totals of the transactions matching the filters',
  })
  @ApiResponse({ status: 200, description: 'Totals of the matching transactions.' })
  async summary(@ActiveProfile() profileId: string, @Query() query: QueryTransactionsDto) {
    return this.transactionQueryService.summary(profileId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get transaction details by ID' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction details.' })
  async findOne(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionEntity> {
    return this.transactionQueryService.findOne(profileId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new financial transaction' })
  @ApiResponse({ status: 201, description: 'Transaction created successfully.' })
  async create(
    @ActiveProfile() profileId: string,
    @Body() dto: CreateTransactionDto,
  ): Promise<OperationResult<TransactionEntity>> {
    return operationResult(
      await this.transactionsService.create(profileId, dto),
      SuccessCode.TRANSACTION_CREATED,
    );
  }
}
