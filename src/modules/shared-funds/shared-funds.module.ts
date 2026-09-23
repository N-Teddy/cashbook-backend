import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../../database/entities/account.entity';
import { PersonEntity } from '../../database/entities/person.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { SharedFundEntity } from '../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { SharedFundsController } from './shared-funds.controller';
import { SharedFundsService } from './shared-funds.service';
import { SharedFundsTransactionsController } from './shared-funds-transactions.controller';
import { SharedFundsTransactionsService } from './shared-funds-transactions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SharedFundEntity,
      SharedFundContributionEntity,
      ProfileEntity,
      PersonEntity,
      AccountEntity,
    ]),
  ],
  controllers: [SharedFundsController, SharedFundsTransactionsController],
  providers: [SharedFundsService, SharedFundsTransactionsService],
  exports: [SharedFundsService, SharedFundsTransactionsService],
})
export class SharedFundsModule {}
