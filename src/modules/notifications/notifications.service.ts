import * as fs from 'node:fs';
import * as path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import * as handlebars from 'handlebars';
import * as nodemailer from 'nodemailer';
import { AppConfigService } from '../../common/config/config.service';
import { OtpType } from '../../common/enums/otp-type.enum';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private transporter: nodemailer.Transporter;
  private templateCache: Map<string, handlebars.TemplateDelegate> = new Map();

  constructor(private readonly configService: AppConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.smtpHost,
      port: this.configService.smtpPort,
      secure: this.configService.smtpSecure,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 5000,
      auth:
        this.configService.smtpUser && this.configService.smtpPass
          ? {
              user: this.configService.smtpUser,
              pass: this.configService.smtpPass,
            }
          : undefined,
    });
  }

  private getTemplate(templateName: string): handlebars.TemplateDelegate {
    const cached = this.templateCache.get(templateName);
    if (cached) {
      return cached;
    }

    const templatePath = path.join(__dirname, 'templates', `${templateName}.hbs`);
    let source: string;
    try {
      source = fs.readFileSync(templatePath, 'utf8');
    } catch (_err) {
      // Fallback path check if executed from dist or src
      const altPath = path.join(
        process.cwd(),
        'src',
        'modules',
        'notifications',
        'templates',
        `${templateName}.hbs`,
      );
      source = fs.readFileSync(altPath, 'utf8');
    }

    const compiled = handlebars.compile(source);
    this.templateCache.set(templateName, compiled);
    return compiled;
  }

  async sendOtpEmail(to: string, code: string, type: OtpType): Promise<void> {
    let subject = 'Cashbook Verification Code';
    let title = 'Verify Your Email Address';
    let actionText = 'Use the verification code below to complete your email verification:';
    let templateName = 'otp-verification';

    if (type === OtpType.PASSWORD_RESET) {
      subject = 'Cashbook Password Reset Code';
      title = 'Reset Your Password';
      actionText = 'Use the security code below to reset your Cashbook account password:';
      templateName = 'password-reset';
    } else if (type === OtpType.ACCOUNT_LINKING) {
      subject = 'Cashbook Account Linking Verification';
      title = 'Link Your Password Credentials';
      actionText =
        'Use the verification code below to confirm linking your email/password credentials:';
      templateName = 'account-linking';
    } else if (type === OtpType.PIN_RESET) {
      subject = 'Cashbook Profile PIN Reset Code';
      title = 'Reset Your Profile PIN';
      actionText = 'Use the security code below to reset your Cashbook profile security PIN:';
      templateName = 'pin-reset';
    }

    const template = this.getTemplate(templateName);
    const htmlContent = template({
      title,
      actionText,
      code,
    });

    try {
      await this.transporter.sendMail({
        from: this.configService.smtpFrom,
        to,
        subject,
        html: htmlContent,
      });

      this.logger.log(
        `[NOTIFICATIONS] Sent ${templateName} OTP email to ${to} via SMTP ${this.configService.smtpHost}:${this.configService.smtpPort}`,
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;
      this.logger.error(`[NOTIFICATIONS] Failed to send email to ${to}: ${msg}`, stack);
      throw error;
    }
  }
}
