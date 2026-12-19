import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TemplateEntity } from '../../database/entities/template.entity';
import { AccountsModule } from '../accounts/accounts.module';
import { LedgerModule } from '../ledger/ledger.module';
import { PeopleModule } from '../people/people.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { TemplatesController } from './controllers/templates.controller';
import { TemplatesService } from './services/templates.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TemplateEntity, ProfileEntity]),
    TransactionsModule,
    PeopleModule,
    AccountsModule,
    LedgerModule,
  ],
  controllers: [TemplatesController],
  providers: [TemplatesService],
  exports: [TemplatesService],
})
export class TemplatesModule {}
