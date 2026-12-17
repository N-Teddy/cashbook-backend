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
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { ReverseTransactionDto, UpdateTransactionMetadataDto } from '../dto';
import { TransactionMetadataService } from '../services/transaction-metadata.service';
import { TransactionReversalService } from '../services/transaction-reversal.service';

@ApiTags('Transaction Corrections')
@Controller('transactions')
@ProfileScoped()
export class TransactionCorrectionsController {
  constructor(
    private readonly transactionReversalService: TransactionReversalService,
    private readonly transactionMetadataService: TransactionMetadataService,
  ) {}

  @Post(':id/reverse')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reverse a financial transaction (immutable reversal workflow)' })
  @ApiParam({ name: 'id', description: 'Transaction UUID to reverse', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction reversed successfully.' })
  async reverse(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseTransactionDto,
  ): Promise<OperationResult<TransactionEntity>> {
    return operationResult(
      await this.transactionReversalService.reverse(profileId, id, dto),
      SuccessCode.TRANSACTION_REVERSED,
    );
  }

  @Patch(':id/metadata')
  @ApiOperation({ summary: 'Update non-financial transaction metadata' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction metadata updated successfully.' })
  async updateMetadata(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTransactionMetadataDto,
  ): Promise<OperationResult<TransactionEntity>> {
    return operationResult(
      await this.transactionMetadataService.updateMetadata(profileId, id, dto),
      SuccessCode.TRANSACTION_METADATA_UPDATED,
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive transaction' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<TransactionEntity>> {
    return operationResult(
      await this.transactionMetadataService.archive(profileId, id),
      SuccessCode.TRANSACTION_ARCHIVED,
    );
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive transaction' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OperationResult<TransactionEntity>> {
    return operationResult(
      await this.transactionMetadataService.unarchive(profileId, id),
      SuccessCode.TRANSACTION_UNARCHIVED,
    );
  }
}
