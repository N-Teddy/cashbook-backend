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
import { UploadModule } from '../upload';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';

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
  ],
  controllers: [TransactionsController],
  providers: [TransactionsService],
  exports: [TransactionsService],
})
export class TransactionsModule {}
