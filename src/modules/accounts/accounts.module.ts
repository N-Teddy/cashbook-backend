import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../../database/entities/account.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TransactionEntity } from '../../database/entities/transaction.entity';
import { LedgerModule } from '../ledger/ledger.module';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { AccountsTransactionsController } from './accounts-transactions.controller';
import { AccountsTransactionsService } from './accounts-transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AccountEntity, ProfileEntity, TransactionEntity]),
    LedgerModule,
  ],
  controllers: [AccountsController, AccountsTransactionsController],
  providers: [AccountsService, AccountsTransactionsService],
  exports: [AccountsService, AccountsTransactionsService],
})
export class AccountsModule {}
