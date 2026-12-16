import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlaceEntity } from '../../database/entities/place.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TransactionEntity } from '../../database/entities/transaction.entity';
import { LedgerModule } from '../ledger/ledger.module';
import { UploadModule } from '../upload';
import { PlacesController } from './controllers/places.controller';
import { PlacesService } from './services/places.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PlaceEntity, ProfileEntity, TransactionEntity]),
    UploadModule,
    LedgerModule,
  ],
  controllers: [PlacesController],
  providers: [PlacesService],
  exports: [PlacesService],
})
export class PlacesModule {}
