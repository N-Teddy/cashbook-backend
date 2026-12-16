import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { ReverseTransactionDto, UpdateTransactionMetadataDto } from '../dto';
import { TransactionMetadataService } from '../services/transaction-metadata.service';
import { TransactionReversalService } from '../services/transaction-reversal.service';

@ApiTags('Transaction Corrections')
@Controller('transactions')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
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
  ): Promise<TransactionEntity> {
    return this.transactionReversalService.reverse(profileId, id, dto);
  }

  @Patch(':id/metadata')
  @ApiOperation({ summary: 'Update non-financial transaction metadata' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction metadata updated successfully.' })
  async updateMetadata(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTransactionMetadataDto,
  ): Promise<TransactionEntity> {
    return this.transactionMetadataService.updateMetadata(profileId, id, dto);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive transaction' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction archived successfully.' })
  async archive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionEntity> {
    return this.transactionMetadataService.archive(profileId, id);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unarchive transaction' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Transaction unarchived successfully.' })
  async unarchive(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionEntity> {
    return this.transactionMetadataService.unarchive(profileId, id);
  }
}
