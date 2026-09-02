import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { EmailOtpEntity } from '../../database/entities/email-otp.entity';
import { OtpType } from '../../common/enums/otp-type.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { AppConfigService } from '../../common/config/config.service';
import { CustomErrorException } from '../../common/exceptions/custom-error.exception';
import { RESPONSE_CODES } from '../../common/constants/response-codes';

@Injectable()
export class OtpService {
  constructor(
    @InjectRepository(EmailOtpEntity)
    private readonly otpRepository: Repository<EmailOtpEntity>,
    private readonly notificationsService: NotificationsService,
    private readonly configService: AppConfigService,
  ) {}

  async generateAndSendOtp(email: string, type: OtpType): Promise<void> {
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

    await this.otpRepository.update(
      { email: cleanEmail, type, isUsed: false },
      { isUsed: true },
    );

    const code = randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(code, this.configService.saltRoundsOtp);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const otpEntity = this.otpRepository.create({
      email: cleanEmail,
      codeHash,
      type,
      expiresAt,
      attemptsCount: 0,
      isUsed: false,
    });

    await this.otpRepository.save(otpEntity);

    try {
      await this.notificationsService.sendOtpEmail(cleanEmail, code, type);
    } catch (error) {
      // Don't rethrow — OTP is saved in DB, user can retry via resend-otp
      console.error(`Failed to send OTP email to ${cleanEmail}:`, error);
    }
  }


  async verifyOtp(email: string, code: string, type: OtpType): Promise<boolean> {
    const cleanEmail = email.toLowerCase().trim();

    const otp = await this.otpRepository.findOne({
      where: {
        email: cleanEmail,
        type,
        isUsed: false,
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
