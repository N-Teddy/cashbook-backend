import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { FeedbackController } from './feedback.controller';

@Module({ imports: [NotificationsModule], controllers: [FeedbackController] })
export class FeedbackModule {}
