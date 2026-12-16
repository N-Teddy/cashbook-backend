import { Global, Module } from '@nestjs/common';
import { ReferenceController } from './controllers/reference.controller';
import { CurrencyService } from './services/currency.service';

@Global()
@Module({
  controllers: [ReferenceController],
  providers: [CurrencyService],
  exports: [CurrencyService],
})
export class ReferenceModule {}
