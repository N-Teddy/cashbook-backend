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
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { CreateTransactionDto, QueryTransactionsDto } from '../dto';
import { TransactionQueryService } from '../services/transaction-query.service';
import { TransactionsService } from '../services/transactions.service';

@ApiTags('Transactions')
@Controller('transactions')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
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
  ): Promise<TransactionEntity> {
    return this.transactionsService.create(profileId, dto);
  }
}
