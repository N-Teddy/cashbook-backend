import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { MoreThan, Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { RESPONSE_CODES } from '../../../common/constants/response-codes';
import { OtpType } from '../../../common/enums/otp-type.enum';
import { CustomErrorException } from '../../../common/exceptions/custom-error.exception';
import { EmailOtpEntity } from '../../../database/entities/email-otp.entity';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class OtpService {
  constructor(
    @InjectRepository(EmailOtpEntity)
    private readonly otpRepository: Repository<EmailOtpEntity>,
    private readonly notificationsService: NotificationsService,
    private readonly configService: AppConfigService,
  ) {}

  async generateAndSendOtp(email: string, type: OtpType, subject?: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();

    const recentOtp = await this.otpRepository.findOne({
      where: {
        email: cleanEmail,
        type,
        isUsed: false,
        createdAt: MoreThan(new Date(Date.now() - 60 * 1000)),
      },
    });

    if (recentOtp) {
      throw new CustomErrorException(RESPONSE_CODES.TOO_MANY_REQUESTS, {
        message: 'Please wait 60 seconds before requesting another code.',
      });
    }

    await this.otpRepository.update({ email: cleanEmail, type, isUsed: false }, { isUsed: true });

    const code = randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(code, this.configService.saltRoundsOtp);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const otpEntity = this.otpRepository.create({
      email: cleanEmail,
      codeHash,
      type,
      subject: subject ?? null,
      expiresAt,
      attemptsCount: 0,
      isUsed: false,
    });

    await this.otpRepository.save(otpEntity);

    // Fire email sending asynchronously so HTTP request doesn't hang on slow/unreachable SMTP
    this.notificationsService.sendOtpEmail(cleanEmail, code, type).catch((error) => {
      console.error(`Failed to send OTP email to ${cleanEmail}:`, error);
    });
  }

  /** Public OTP endpoints: a cooldown error would reveal that the email exists, so drop it. */
  async sendQuietly(email: string, type: OtpType): Promise<void> {
    try {
      await this.generateAndSendOtp(email, type);
    } catch (err) {
      if (!(err instanceof CustomErrorException && err.getStatus() === 429)) throw err;
    }
  }

  async verifyOtp(email: string, code: string, type: OtpType, subject?: string): Promise<boolean> {
    const cleanEmail = email.toLowerCase().trim();

    const otp = await this.otpRepository.findOne({
      where: {
        email: cleanEmail,
        type,
        isUsed: false,
        ...(subject && { subject }),
      },
      order: { createdAt: 'DESC' },
    });

    if (!otp) {
      throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
        message: 'No active OTP verification session found.',
      });
    }

    if (otp.expiresAt < new Date()) {
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'OTP code has expired. Please request a new code.',
      });
    }

    if (otp.attemptsCount >= 5) {
      otp.isUsed = true;
      await this.otpRepository.save(otp);
      throw new CustomErrorException(RESPONSE_CODES.TOO_MANY_REQUESTS, {
        message: 'Too many incorrect attempts. Please request a new code.',
      });
    }

    const isValid = await bcrypt.compare(code, otp.codeHash);
    if (!isValid) {
      otp.attemptsCount += 1;
      await this.otpRepository.save(otp);
      throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS, {
        message: `Invalid OTP code. ${5 - otp.attemptsCount} attempts remaining.`,
      });
    }

    otp.isUsed = true;
    await this.otpRepository.save(otp);
    return true;
  }
}
