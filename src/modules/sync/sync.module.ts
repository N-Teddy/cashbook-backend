import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  TemplateEntity,
  TransactionEntity,
} from '../../database/entities';
import { LedgerModule } from '../ledger/ledger.module';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AccountEntity,
      TransactionEntity,
      PersonEntity,
      FundEntity,
      CollectionEntity,
      PlaceEntity,
      TemplateEntity,
    ]),
    LedgerModule,
  ],
  controllers: [SyncController],
  providers: [SyncService],
  exports: [SyncService],
})
export class SyncModule {}
