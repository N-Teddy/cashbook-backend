import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './common/config/config.module';
import { envValidationSchema } from './common/config/env.validation';
import { AppLoggerModule } from './common/logger/logger.module';
import { DatabaseModule } from './database/database.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { AuthModule } from './modules/auth/auth.module';
import { CategoriesTagsModule } from './modules/categories-tags/categories-tags.module';
import { CollectionsModule } from './modules/collections/collections.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { FundsModule } from './modules/funds/funds.module';
import { HealthModule } from './modules/health/health.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PeopleModule } from './modules/people/people.module';
import { PlacesModule } from './modules/places/places.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { ReferenceModule } from './modules/reference/reference.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SharedFundsModule } from './modules/shared-funds/shared-funds.module';
import { SyncModule } from './modules/sync/sync.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { UploadModule } from './modules/upload/upload.module';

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
    AccountsModule,
    FundsModule,
    SharedFundsModule,
    PeopleModule,
    PlacesModule,
    CollectionsModule,
    TransactionsModule,
    UploadModule,
    SyncModule,
    DashboardModule,
    ReportsModule,
    TemplatesModule,
    LedgerModule,
    ReferenceModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
