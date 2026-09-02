import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { SharedFundEntity } from '../../database/entities/shared-fund.entity';
import { SharedFundContributionEntity } from '../../database/entities/shared-fund-contribution.entity';
import { SharedFundsController } from './shared-funds.controller';
import { SharedFundsService } from './shared-funds.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([SharedFundEntity, SharedFundContributionEntity, ProfileEntity]),
  ],
  controllers: [SharedFundsController],
  providers: [SharedFundsService],
  exports: [SharedFundsService],
})
export class SharedFundsModule {}
