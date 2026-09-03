import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CollectionEntity,
  PersonEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../database/entities';
import { LedgerService } from './ledger.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TransactionEntity,
      TransactionSplitSourceEntity,
      PersonEntity,
      CollectionEntity,
    ]),
  ],
  providers: [LedgerService],
  exports: [LedgerService],
})
export class LedgerModule {}
