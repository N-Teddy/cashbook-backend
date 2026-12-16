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
import { BalanceGuardService } from './services/balance-guard.service';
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
  providers: [LedgerService, BalanceGuardService],
  exports: [LedgerService, BalanceGuardService],
})
export class LedgerModule {}
