import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountEntity,
  AttachmentEntity,
  CategoryEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  ProfileEntity,
  TagEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../database/entities';
import { LedgerModule } from '../ledger/ledger.module';
import { UploadModule } from '../upload';
import { TransactionAttachmentsController } from './controllers/transaction-attachments.controller';
import { TransactionCorrectionsController } from './controllers/transaction-corrections.controller';
import { TransactionsController } from './controllers/transactions.controller';
import { TransactionMetadataService } from './services/transaction-metadata.service';
import { TransactionQueryService } from './services/transaction-query.service';
import { TransactionRefsService } from './services/transaction-refs.service';
import { TransactionReversalService } from './services/transaction-reversal.service';
import { TransactionsService } from './services/transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TransactionEntity,
      TransactionSplitSourceEntity,
      AttachmentEntity,
      AccountEntity,
      ProfileEntity,
      FundEntity,
      CollectionEntity,
      PlaceEntity,
      PersonEntity,
      CategoryEntity,
      TagEntity,
    ]),
    UploadModule,
    LedgerModule,
  ],
  controllers: [
    TransactionsController,
    TransactionCorrectionsController,
    TransactionAttachmentsController,
  ],
  providers: [
    TransactionQueryService,
    TransactionRefsService,
    TransactionsService,
    TransactionReversalService,
    TransactionMetadataService,
  ],
  exports: [
    TransactionQueryService,
    TransactionRefsService,
    TransactionsService,
    TransactionReversalService,
    TransactionMetadataService,
  ],
})
export class TransactionsModule {}
