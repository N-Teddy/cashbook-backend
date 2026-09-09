import { Global, Module } from '@nestjs/common';
import { CurrencyService } from './currency.service';
import { ReferenceController } from './reference.controller';

@Global()
@Module({
  controllers: [ReferenceController],
  providers: [CurrencyService],
  exports: [CurrencyService],
})
export class ReferenceModule {}
