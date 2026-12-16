import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../../database/entities/account.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TransactionEntity } from '../../database/entities/transaction.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { AuthModule } from '../auth/auth.module';
import { UploadModule } from '../upload';
import { ProfileSecurityController } from './controllers/profile-security.controller';
import { ProfilesController } from './controllers/profiles.controller';
import { ProfilePinService } from './services/profile-pin.service';
import { ProfilesService } from './services/profiles.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProfileEntity, UserEntity, TransactionEntity, AccountEntity]),
    AuthModule,
    UploadModule,
  ],
  controllers: [ProfilesController, ProfileSecurityController],
  providers: [ProfilesService, ProfilePinService],
  exports: [ProfilesService, ProfilePinService],
})
export class ProfilesModule {}
