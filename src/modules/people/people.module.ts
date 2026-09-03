import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountEntity,
  PersonEntity,
  ProfileEntity,
  TransactionEntity,
} from '../../database/entities';
import { LedgerModule } from '../ledger/ledger.module';
import { UploadModule } from '../upload';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';
import { PeopleTransactionsController } from './people-transactions.controller';
import { PeopleTransactionsService } from './people-transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PersonEntity, ProfileEntity, TransactionEntity, AccountEntity]),
    UploadModule,
    LedgerModule,
  ],
  controllers: [PeopleController, PeopleTransactionsController],
  providers: [PeopleService, PeopleTransactionsService],
  exports: [PeopleService, PeopleTransactionsService],
})
export class PeopleModule {}
