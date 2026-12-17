import { randomInt } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { MoreThan, Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import { OtpType } from '../../../common/enums/otp-type.enum';
import {
  AppException,
  BadRequestAppException,
  UnauthorizedAppException,
} from '../../../common/exceptions/app.exception';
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
      throw new AppException(ErrorCode.AUTH_OTP_COOLDOWN, HttpStatus.TOO_MANY_REQUESTS);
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
      if (!(err instanceof AppException && err.getStatus() === 429)) throw err;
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
      throw new BadRequestAppException(ErrorCode.AUTH_OTP_SESSION_NOT_FOUND);
    }

    if (otp.expiresAt < new Date()) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_OTP_EXPIRED);
    }

    if (otp.attemptsCount >= 5) {
      otp.isUsed = true;
      await this.otpRepository.save(otp);
      throw new AppException(ErrorCode.AUTH_OTP_TOO_MANY_ATTEMPTS, HttpStatus.TOO_MANY_REQUESTS);
    }

    const isValid = await bcrypt.compare(code, otp.codeHash);
    if (!isValid) {
      otp.attemptsCount += 1;
      await this.otpRepository.save(otp);
      throw new UnauthorizedAppException(ErrorCode.AUTH_OTP_INVALID, {
        attemptsLeft: 5 - otp.attemptsCount,
      });
    }

    otp.isUsed = true;
    await this.otpRepository.save(otp);
    return true;
  }
}
