import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountEntity,
  CategoryEntity,
  FundEntity,
  PersonEntity,
  TransactionEntity,
} from '../../database/entities';
import { LedgerModule } from '../ledger/ledger.module';
import { FundsController } from './funds.controller';
import { FundsService } from './funds.service';
import { FundsTransactionsController } from './funds-transactions.controller';
import { FundsTransactionsService } from './funds-transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FundEntity,
      AccountEntity,
      TransactionEntity,
      PersonEntity,
      CategoryEntity,
    ]),
    LedgerModule,
  ],
  controllers: [FundsController, FundsTransactionsController],
  providers: [FundsService, FundsTransactionsService],
  exports: [FundsService, FundsTransactionsService],
})
export class FundsModule {}
