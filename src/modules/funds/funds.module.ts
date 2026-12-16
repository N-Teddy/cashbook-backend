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
import { TransactionsModule } from '../transactions/transactions.module';
import { FundMovementsController } from './controllers/fund-movements.controller';
import { FundStatementsController } from './controllers/fund-statements.controller';
import { FundsController } from './controllers/funds.controller';
import { FundReallocationService } from './services/fund-reallocation.service';
import { FundStatementService } from './services/fund-statement.service';
import { FundsService } from './services/funds.service';
import { FundsTransactionsService } from './services/funds-transactions.service';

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
    TransactionsModule,
  ],
  controllers: [FundsController, FundMovementsController, FundStatementsController],
  providers: [
    FundsService,
    FundsTransactionsService,
    FundReallocationService,
    FundStatementService,
  ],
  exports: [FundsService, FundsTransactionsService, FundReallocationService, FundStatementService],
})
export class FundsModule {}
