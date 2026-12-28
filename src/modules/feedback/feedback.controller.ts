import { Body, Controller, HttpCode, HttpStatus, Logger, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { SuccessCode } from '../../common/constants/success-codes';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OperationResult, operationResult } from '../../common/interfaces/operation-result';
import { UserEntity } from '../../database/entities/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { ReportCrashDto, SendFeedbackDto } from './send-feedback.dto';

@ApiTags('Feedback')
@Controller('feedback')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class FeedbackController {
  private readonly logger = new Logger('AppCrash');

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

  /** A failure the app caught on a phone. Open to anyone, the app may break before sign-in, so it is rate limited. */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('crash')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Report a failure of the app to the team' })
  @ApiResponse({ status: 200, description: 'Report received.' })
  async crash(@Body() dto: ReportCrashDto): Promise<OperationResult<null>> {
    const subject = `app ${dto.fatal ? 'crash' : 'error'} ${dto.app} (${dto.where})`;
    this.logger.error(`${subject}: ${dto.message}`, dto.stack);
    await this.notifications.sendProblem(
      subject,
      `${dto.message}\n\nAt: ${dto.at ?? 'unknown'}\n\n${dto.stack ?? 'No stack.'}`,
    );
    return operationResult(null, SuccessCode.FEEDBACK_SENT);
  }
}
