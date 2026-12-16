import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { RESPONSE_CODES } from '../../../common/constants/response-codes';
import { OtpType } from '../../../common/enums/otp-type.enum';
import { CustomErrorException } from '../../../common/exceptions/custom-error.exception';
import { isProfileUnlockValid, signProfileUnlock } from '../../../common/utils/profile-unlock.util';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { OtpService } from '../../auth/services/otp.service';
import { ChangePinDto } from '../dto/change-pin.dto';
import { ResetPinDto } from '../dto/reset-pin.dto';
import { VerifyPinDto } from '../dto/verify-pin.dto';

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 15 * 60 * 1000;

/** Profile PIN lock: verify (with lockout), change, forgot/reset by email OTP, and the unlock check other profile writes need. */
@Injectable()
export class ProfilePinService {
  constructor(
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    private readonly configService: AppConfigService,
    private readonly otpService: OtpService,
  ) {}

  /** Loads the profile with its PIN fields, which are never selected by default. */
  async findWithPin(userId: string, profileId: string): Promise<ProfileEntity> {
    const profile = await this.profileRepository
      .createQueryBuilder('profile')
      .addSelect(['profile.pinHash', 'profile.pinFailedAttempts', 'profile.pinLockedUntil'])
      .where('profile.id = :profileId AND profile.userId = :userId', { profileId, userId })
      .getOne();
    if (!profile) {
      throw new CustomErrorException(RESPONSE_CODES.PROFILE_NOT_FOUND);
    }
    return profile;
  }

  /** Changing or deleting a locked profile needs the same unlock as reading its data. */
  assertUnlocked(user: UserEntity, profile: ProfileEntity, unlockToken?: string): void {
    if (!profile.isLockEnabled || !profile.pinHash) return;
    const ok = isProfileUnlockValid(
      unlockToken,
      this.configService.jwtSecret,
      user.id,
      user.sessionId,
      profile.id,
      profile.pinHash,
    );
    if (!ok) throw new CustomErrorException(RESPONSE_CODES.PROFILE_LOCKED);
  }

  /** Compares a PIN with a 5-strike, 15-minute lockout. */
  private async checkPin(profile: ProfileEntity, pin: string): Promise<boolean> {
    if (profile.pinLockedUntil && profile.pinLockedUntil > new Date()) {
      throw new CustomErrorException(RESPONSE_CODES.PIN_ATTEMPTS_EXCEEDED);
    }
    const ok = await bcrypt.compare(pin, profile.pinHash ?? '');
    const attempts = ok ? 0 : (profile.pinFailedAttempts ?? 0) + 1;
    const lockedUntil = attempts >= MAX_PIN_ATTEMPTS ? new Date(Date.now() + PIN_LOCKOUT_MS) : null;
    if (attempts !== profile.pinFailedAttempts || lockedUntil) {
      await this.profileRepository.update(
        { id: profile.id },
        { pinFailedAttempts: lockedUntil ? 0 : attempts, pinLockedUntil: lockedUntil },
      );
    }
    if (lockedUntil) throw new CustomErrorException(RESPONSE_CODES.PIN_ATTEMPTS_EXCEEDED);
    return ok;
  }

  /** On success returns the unlock token to send as `X-Profile-Unlock` on this profile's requests. */
  async verifyPin(
    user: UserEntity,
    profileId: string,
    dto: VerifyPinDto,
  ): Promise<{ valid: boolean; unlockToken?: string }> {
    const profile = await this.findWithPin(user.id, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      return { valid: true };
    }

    if (!(await this.checkPin(profile, dto.pin))) {
      throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS, {
        message: 'Incorrect profile PIN code.',
      });
    }

    const unlockToken = signProfileUnlock(
      this.configService.jwtSecret,
      user.id,
      user.sessionId,
      profile.id,
      profile.pinHash,
    );
    return { valid: true, unlockToken };
  }

  async changePin(
    userId: string,
    profileId: string,
    dto: ChangePinDto,
  ): Promise<{ message: string }> {
    const profile = await this.findWithPin(userId, profileId);

    if (profile.pinHash) {
      if (!dto.oldPin) {
        throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
          message: 'Current profile PIN is required to change PIN.',
        });
      }
      if (!(await this.checkPin(profile, dto.oldPin))) {
        throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS, {
          message: 'Incorrect current profile PIN code.',
        });
      }
    }

    await this.profileRepository.update(
      { id: profile.id },
      {
        pinHash: await bcrypt.hash(dto.newPin, this.configService.saltRoundsPin),
        isLockEnabled: true,
      },
    );

    return { message: 'Profile PIN updated successfully.' };
  }

  async forgotPin(user: UserEntity, profileId: string): Promise<{ message: string }> {
    const profile = await this.findWithPin(user.id, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
        message: 'Security PIN lock is not configured on this profile.',
      });
    }

    await this.otpService.generateAndSendOtp(user.email, OtpType.PIN_RESET, profile.id);

    return { message: RESPONSE_CODES.PIN_RESET_OTP_SENT.defaultMessage };
  }

  async resetPin(
    user: UserEntity,
    profileId: string,
    dto: ResetPinDto,
  ): Promise<{ message: string }> {
    const profile = await this.findWithPin(user.id, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
        message: 'Security PIN lock is not configured on this profile.',
      });
    }

    // Bound to this profile: a code requested for another profile does not work here.
    await this.otpService.verifyOtp(user.email, dto.code, OtpType.PIN_RESET, profile.id);

    await this.profileRepository.update(
      { id: profile.id },
      {
        pinHash: await bcrypt.hash(dto.newPin, this.configService.saltRoundsPin),
        isLockEnabled: true,
        pinFailedAttempts: 0,
        pinLockedUntil: null,
      },
    );

    return { message: RESPONSE_CODES.PIN_RESET_SUCCESS.defaultMessage };
  }
}
