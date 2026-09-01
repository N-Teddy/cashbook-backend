import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../common/config/config.service';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly configService: AppConfigService) {}

  async sendOtpEmail(to: string, code: string, type: string): Promise<void> {
    // In production/staging, integrates with Nodemailer / SMTP / Resend / AWS SES
    this.logger.log(
      `[EMAIL SERVICE] OTP Code generated for ${to}: [ ${code} ] (Type: ${type})`,
    );
  }
}
