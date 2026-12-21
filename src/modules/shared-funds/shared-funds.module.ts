import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../../database/entities/account.entity';
import { PersonEntity } from '../../database/entities/person.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { SharedFundEntity } from '../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { TransactionsModule } from '../transactions/transactions.module';
import { SharedFundContributorsController } from './controllers/shared-fund-contributors.controller';
import { SharedFundsController } from './controllers/shared-funds.controller';
import { SharedFundsTransactionsController } from './controllers/shared-funds-transactions.controller';
import { SharedFundContributorsService } from './services/shared-fund-contributors.service';
import { SharedFundsService } from './services/shared-funds.service';
import { SharedFundsTransactionsService } from './services/shared-funds-transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SharedFundEntity,
      SharedFundContributionEntity,
      ProfileEntity,
      PersonEntity,
      AccountEntity,
    ]),
    TransactionsModule,
  ],
  controllers: [
    SharedFundsController,
    SharedFundContributorsController,
    SharedFundsTransactionsController,
  ],
  providers: [SharedFundsService, SharedFundContributorsService, SharedFundsTransactionsService],
  exports: [SharedFundsService, SharedFundContributorsService, SharedFundsTransactionsService],
})
export class SharedFundsModule {}
