import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../../database/entities/account.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TransactionEntity } from '../../database/entities/transaction.entity';
import { LedgerModule } from '../ledger/ledger.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { AccountsController } from './controllers/accounts.controller';
import { AccountsTransactionsController } from './controllers/accounts-transactions.controller';
import { AccountsService } from './services/accounts.service';
import { AccountsTransactionsService } from './services/accounts-transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AccountEntity, ProfileEntity, TransactionEntity]),
    LedgerModule,
    TransactionsModule,
  ],
  controllers: [AccountsController, AccountsTransactionsController],
  providers: [AccountsService, AccountsTransactionsService],
  exports: [AccountsService, AccountsTransactionsService],
})
export class AccountsModule {}
