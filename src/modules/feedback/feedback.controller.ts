import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../common/constants/success-codes';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OperationResult, operationResult } from '../../common/interfaces/operation-result';
import { UserEntity } from '../../database/entities/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { SendFeedbackDto } from './send-feedback.dto';

@ApiTags('Feedback')
@Controller('feedback')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class FeedbackController {
  constructor(private readonly notifications: NotificationsService) {}

  // shortcut: no limit per user, add one (with a throttler for the whole API) if this gets abused
  @Post()
  @ApiOperation({ summary: 'Send an idea or an improvement to the support mailbox' })
  @ApiResponse({ status: 201, description: 'Feedback sent.' })
  async send(
    @CurrentUser() user: UserEntity,
    @Body() { kind, message, canReply }: SendFeedbackDto,
  ): Promise<OperationResult<null>> {
    await this.notifications.sendFeedback(kind, message, canReply ? user.email : undefined);
    return operationResult(null, SuccessCode.FEEDBACK_SENT);
  }
}
