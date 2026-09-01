import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppLoggerModule } from './common/logger/logger.module';
import { DatabaseModule } from './database/database.module';
import { AppConfigModule } from './common/config/config.module';
import { AppConfigService } from './common/config/config.service';
import { HealthModule } from './modules/health/health.module';
import { AppEventsModule } from './common/events/events.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { NotificationsModule } from './modules/notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.example'],
    }),
    AppConfigModule,
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    AppLoggerModule,
    AppEventsModule,
    DatabaseModule,
    HealthModule,
    AuthModule,
    ProfilesModule,
    NotificationsModule,
  ],
})
export class AppModule {}

