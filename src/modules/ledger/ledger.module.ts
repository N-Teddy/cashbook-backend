import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../database/entities';
import { LedgerService } from './services/ledger.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TransactionEntity,
      TransactionSplitSourceEntity,
      PersonEntity,
      CollectionEntity,
      PlaceEntity,
      AccountEntity,
      FundEntity,
    ]),
  ],
  providers: [LedgerService],
  exports: [LedgerService],
})
export class LedgerModule {}
