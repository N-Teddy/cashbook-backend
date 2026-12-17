import * as fs from 'node:fs';
import * as path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import * as handlebars from 'handlebars';
import * as nodemailer from 'nodemailer';
import { AppConfigService } from '../../common/config/config.service';
import { OtpType } from '../../common/enums/otp-type.enum';
import { I18nService } from '../../common/i18n/i18n.service';

const TEMPLATE_BY_TYPE: Record<OtpType, string> = {
  [OtpType.EMAIL_VERIFICATION]: 'otp-verification',
  [OtpType.PASSWORD_RESET]: 'password-reset',
  [OtpType.ACCOUNT_LINKING]: 'account-linking',
  [OtpType.PIN_RESET]: 'pin-reset',
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private transporter: nodemailer.Transporter;
  private templateCache: Map<string, handlebars.TemplateDelegate> = new Map();

  constructor(
    private readonly configService: AppConfigService,
    private readonly i18n: I18nService,
  ) {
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
    // Language of the request that triggered the email (set by ResponseInterceptor).
    const lang = this.i18n.current();
    const { otp, footer } = this.i18n.email(lang);
    const { subject, title, actionText, notice } = otp[type];
    const templateName = TEMPLATE_BY_TYPE[type];

    const htmlContent = this.getTemplate(templateName)({
      lang,
      title,
      actionText,
      notice,
      footer,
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
