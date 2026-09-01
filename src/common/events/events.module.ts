import { Global, Module } from '@nestjs/common';
import { AppEventListener } from './listeners/app-event.listener';
import { AppEventsService } from './events.service';

@Global()
@Module({
  providers: [AppEventListener, AppEventsService],
  exports: [AppEventsService],
})
export class AppEventsModule {}
