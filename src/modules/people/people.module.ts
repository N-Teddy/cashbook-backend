import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountEntity,
  PersonEntity,
  ProfileEntity,
  TransactionEntity,
} from '../../database/entities';
import { LedgerModule } from '../ledger/ledger.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { UploadModule } from '../upload';
import { PeopleController } from './controllers/people.controller';
import { PeopleTransactionsController } from './controllers/people-transactions.controller';
import { PeopleService } from './services/people.service';
import { PeopleTransactionsService } from './services/people-transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PersonEntity, ProfileEntity, TransactionEntity, AccountEntity]),
    UploadModule,
    LedgerModule,
    TransactionsModule,
  ],
  controllers: [PeopleController, PeopleTransactionsController],
  providers: [PeopleService, PeopleTransactionsService],
  exports: [PeopleService, PeopleTransactionsService],
})
export class PeopleModule {}
