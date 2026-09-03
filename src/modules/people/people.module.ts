import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PersonEntity } from '../../database/entities/person.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { LedgerModule } from '../ledger/ledger.module';
import { UploadModule } from '../upload';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';

@Module({
  imports: [TypeOrmModule.forFeature([PersonEntity, ProfileEntity]), UploadModule, LedgerModule],
  controllers: [PeopleController],
  providers: [PeopleService],
  exports: [PeopleService],
})
export class PeopleModule {}
