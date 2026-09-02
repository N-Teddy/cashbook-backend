import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppLoggerModule } from './common/logger/logger.module';
import { DatabaseModule } from './database/database.module';
import { AppConfigModule } from './common/config/config.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { CategoriesTagsModule } from './modules/categories-tags/categories-tags.module';

import { envValidationSchema } from './common/config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      validationSchema: envValidationSchema,
    }),
    AppConfigModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    AppLoggerModule,
    DatabaseModule,
    HealthModule,
    AuthModule,
    ProfilesModule,
    NotificationsModule,
    CategoriesTagsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}

