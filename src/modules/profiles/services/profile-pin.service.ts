import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import { OtpType } from '../../../common/enums/otp-type.enum';
import {
  AppException,
  BadRequestAppException,
  NotFoundAppException,
  UnauthorizedAppException,
} from '../../../common/exceptions/app.exception';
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
      throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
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
    if (!ok) throw new AppException(ErrorCode.PROFILE_LOCKED, HttpStatus.LOCKED);
  }

  /** Compares a PIN with a 5-strike, 15-minute lockout. */
  private async checkPin(profile: ProfileEntity, pin: string): Promise<boolean> {
    if (profile.pinLockedUntil && profile.pinLockedUntil > new Date()) {
      throw new AppException(ErrorCode.PROFILE_PIN_ATTEMPTS_EXCEEDED, HttpStatus.TOO_MANY_REQUESTS);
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
    if (lockedUntil)
      throw new AppException(ErrorCode.PROFILE_PIN_ATTEMPTS_EXCEEDED, HttpStatus.TOO_MANY_REQUESTS);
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
      throw new UnauthorizedAppException(ErrorCode.PROFILE_PIN_INCORRECT);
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

  async changePin(userId: string, profileId: string, dto: ChangePinDto): Promise<void> {
    const profile = await this.findWithPin(userId, profileId);

    if (profile.pinHash) {
      if (!dto.oldPin) {
        throw new BadRequestAppException(ErrorCode.PROFILE_CURRENT_PIN_REQUIRED);
      }
      if (!(await this.checkPin(profile, dto.oldPin))) {
        throw new UnauthorizedAppException(ErrorCode.PROFILE_CURRENT_PIN_INCORRECT);
      }
    }

    await this.profileRepository.update(
      { id: profile.id },
      {
        pinHash: await bcrypt.hash(dto.newPin, this.configService.saltRoundsPin),
        isLockEnabled: true,
      },
    );
  }

  /** Turns the lock off: the PIN is checked first, then forgotten together with fingerprint unlock. */
  async removePin(userId: string, profileId: string, dto: VerifyPinDto): Promise<void> {
    const profile = await this.findWithPin(userId, profileId);

    if (!profile.pinHash) {
      throw new BadRequestAppException(ErrorCode.PROFILE_PIN_NOT_CONFIGURED);
    }
    if (!(await this.checkPin(profile, dto.pin))) {
      throw new UnauthorizedAppException(ErrorCode.PROFILE_PIN_INCORRECT);
    }

    await this.profileRepository.update(
      { id: profile.id },
      {
        pinHash: null,
        isLockEnabled: false,
        isBiometricEnabled: false,
        pinFailedAttempts: 0,
        pinLockedUntil: null,
      },
    );
  }

  async forgotPin(user: UserEntity, profileId: string): Promise<void> {
    const profile = await this.findWithPin(user.id, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      throw new BadRequestAppException(ErrorCode.PROFILE_PIN_NOT_CONFIGURED);
    }

    await this.otpService.generateAndSendOtp(user.email, OtpType.PIN_RESET, profile.id);
  }

  async resetPin(user: UserEntity, profileId: string, dto: ResetPinDto): Promise<void> {
    const profile = await this.findWithPin(user.id, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      throw new BadRequestAppException(ErrorCode.PROFILE_PIN_NOT_CONFIGURED);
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
  }
}
