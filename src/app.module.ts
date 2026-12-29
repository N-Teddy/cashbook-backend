import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AppConfigModule } from './common/config/config.module';
import { envValidationSchema } from './common/config/env.validation';
import {
  GlobalExceptionFilter,
  SERVER_ERROR_ALERT,
} from './common/filters/global-exception.filter';
import { I18nModule } from './common/i18n/i18n.module';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { DatabaseModule } from './database/database.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { AuthModule } from './modules/auth/auth.module';
import { AvatarsModule } from './modules/avatars/avatars.module';
import { CategoriesTagsModule } from './modules/categories-tags/categories-tags.module';
import { CollectionsModule } from './modules/collections/collections.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { FundsModule } from './modules/funds/funds.module';
import { HealthModule } from './modules/health/health.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { NotificationsService } from './modules/notifications/notifications.service';
import { PeopleModule } from './modules/people/people.module';
import { PlacesModule } from './modules/places/places.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { ReferenceModule } from './modules/reference/reference.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SharedFundsModule } from './modules/shared-funds/shared-funds.module';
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
    I18nModule,
    DatabaseModule,
    HealthModule,
    AuthModule,
    AvatarsModule,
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
    DashboardModule,
    ReportsModule,
    TemplatesModule,
    LedgerModule,
    ReferenceModule,
    FeedbackModule,
  ],
  providers: [
    {
      provide: SERVER_ERROR_ALERT,
      inject: [NotificationsService],
      useFactory: (mail: NotificationsService) => (subject: string, text: string) =>
        mail.sendProblem(subject, text),
    },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
