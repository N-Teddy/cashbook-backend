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
  private logo?: Buffer;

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

    const compiled = handlebars.compile(this.readAsset(`${templateName}.hbs`).toString('utf8'));
    this.templateCache.set(templateName, compiled);
    return compiled;
  }

  private readAsset(file: string): Buffer {
    try {
      return fs.readFileSync(path.join(__dirname, 'templates', file));
    } catch (_err) {
      // Fallback path check if executed from dist or src
      return fs.readFileSync(
        path.join(process.cwd(), 'src', 'modules', 'notifications', 'templates', file),
      );
    }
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

    this.logo ??= this.readAsset('logo.png');

    try {
      await this.transporter.sendMail({
        from: this.configService.smtpFrom,
        to,
        subject,
        html: htmlContent,
        // Inline (cid) PNG: Gmail and Outlook do not render SVG or data: images.
        attachments: [
          {
            filename: 'cashbook.png',
            content: this.logo,
            cid: 'cashbook-logo',
          },
        ],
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

  /** An idea or improvement for the team, in plain text. `replyTo` only when the user agreed to an answer. */
  async sendFeedback(kind: string, message: string, replyTo?: string): Promise<void> {
    const to = this.configService.supportEmail;
    if (!to) throw new Error('SUPPORT_EMAIL is not set: feedback cannot be sent');
    await this.transporter.sendMail({
      from: this.configService.smtpFrom,
      to,
      replyTo,
      subject: `Cashbook feedback: ${kind}`,
      text: `${message}\n\n${replyTo ? `Reply to: ${replyTo}` : 'No reply wanted.'}`,
    });
  }

  /** A failure in the app or the API, for the team. Never throws: reporting a problem must not cause another. */
  async sendProblem(subject: string, text: string): Promise<void> {
    const to = this.configService.supportEmail;
    if (!to) return;
    await this.transporter
      .sendMail({
        from: this.configService.smtpFrom,
        to,
        subject: `Cashbook problem: ${subject}`,
        text,
      })
      .catch(() => undefined);
  }
}
