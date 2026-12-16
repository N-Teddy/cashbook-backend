import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../common/config/config.service';
import { RESPONSE_CODES } from '../../common/constants/response-codes';
import { OtpType } from '../../common/enums/otp-type.enum';
import { CustomErrorException } from '../../common/exceptions/custom-error.exception';
import { isProfileUnlockValid, signProfileUnlock } from '../../common/utils/profile-unlock.util';
import { AccountEntity } from '../../database/entities/account.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { TransactionEntity } from '../../database/entities/transaction.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { OtpService } from '../auth/otp.service';
import { CurrencyService } from '../reference/currency.service';
import { UploadService } from '../upload/upload.service';
import { ChangePinDto } from './dto/change-pin.dto';
import { CreateProfileDto } from './dto/create-profile.dto';
import { ResetPinDto } from './dto/reset-pin.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { VerifyPinDto } from './dto/verify-pin.dto';

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 15 * 60 * 1000;

@Injectable()
export class ProfilesService {
  constructor(
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    private readonly configService: AppConfigService,
    private readonly uploadService: UploadService,
    private readonly currencyService: CurrencyService,
    private readonly otpService: OtpService,
  ) {}

  async createProfile(userId: string, dto: CreateProfileDto): Promise<ProfileEntity> {
    this.currencyService.assertValidCountryCurrency(dto.country, dto.currency);

    const existingProfiles = await this.profileRepository.find({
      where: { userId },
    });

    const isFirstProfile = existingProfiles.length === 0;
    const isDefault = dto.isDefault !== undefined ? dto.isDefault : isFirstProfile;

    if (isDefault && existingProfiles.length > 0) {
      await this.profileRepository.update({ userId }, { isDefault: false });
    }

    if (dto.isLockEnabled && !dto.pin) {
      throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
        message: 'A 4 or 6-digit numeric PIN is required when enabling profile security lock.',
      });
    }
    // A PIN always turns the lock on (same rule as updateProfile).
    const pinHash = dto.pin
      ? await bcrypt.hash(dto.pin, this.configService.saltRoundsPin)
      : undefined;

    const profile = this.profileRepository.create({
      userId,
      name: dto.name,
      avatarUrl: dto.avatarUrl,
      country: dto.country.toUpperCase(),
      currency: dto.currency.toUpperCase(),
      isDefault,
      isLockEnabled: !!pinHash,
      isBiometricEnabled: dto.isBiometricEnabled ?? false,
      pinHash,
    });

    const savedProfile = await this.profileRepository.save(profile);
    delete savedProfile.pinHash;

    await this.userRepository.update({ id: userId }, { profileCompleted: true });

    return savedProfile;
  }

  async findAllUserProfiles(userId: string): Promise<ProfileEntity[]> {
    return this.profileRepository.find({
      where: { userId },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
  }

  async findProfileById(userId: string, profileId: string): Promise<ProfileEntity> {
    const profile = await this.profileRepository.findOne({
      where: { id: profileId, userId },
    });

    if (!profile) {
      throw new CustomErrorException(RESPONSE_CODES.PROFILE_NOT_FOUND);
    }

    return profile;
  }

  /** Loads the profile with its PIN fields, which are never selected by default. */
  private async findWithPin(userId: string, profileId: string): Promise<ProfileEntity> {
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
  private assertUnlocked(user: UserEntity, profile: ProfileEntity, unlockToken?: string): void {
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

  async updateProfile(
    user: UserEntity,
    profileId: string,
    dto: UpdateProfileDto,
    unlockToken?: string,
  ): Promise<ProfileEntity> {
    const userId = user.id;
    const profile = await this.findWithPin(userId, profileId);
    this.assertUnlocked(user, profile, unlockToken);

    const targetCountry = dto.country !== undefined ? dto.country.toUpperCase() : profile.country;
    const targetCurrency =
      dto.currency !== undefined ? dto.currency.toUpperCase() : profile.currency;
    if (dto.country !== undefined || dto.currency !== undefined) {
      this.currencyService.assertValidCountryCurrency(targetCountry, targetCurrency);
    }

    if (dto.name !== undefined) profile.name = dto.name;
    if (dto.avatarUrl !== undefined) profile.avatarUrl = dto.avatarUrl;
    if (dto.country !== undefined) profile.country = targetCountry;
    if (dto.currency !== undefined && targetCurrency !== profile.currency) {
      const inUse =
        (await this.transactionRepository.exists({ where: { profileId } })) ||
        (await this.accountRepository.exists({ where: { profileId } }));
      if (inUse) {
        throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
          message:
            'Base currency cannot be changed once accounts or transactions exist in this profile.',
        });
      }
      profile.currency = targetCurrency;
    }
    if (dto.pin) {
      if (profile.pinHash) {
        throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
          message:
            'Profile PIN is already configured. Use the change-pin or reset-pin endpoint to modify your PIN.',
        });
      }
      profile.pinHash = await bcrypt.hash(dto.pin, this.configService.saltRoundsPin);
      profile.isLockEnabled = true;
    } else if (dto.isLockEnabled === false) {
      if (profile.pinHash) {
        throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
          message:
            'Cannot disable security lock on a PIN-protected profile directly. Change or reset your PIN first.',
        });
      }
      profile.isLockEnabled = false;
    } else if (dto.isLockEnabled === true) {
      if (!profile.pinHash) {
        throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
          message: 'A 4 or 6-digit numeric PIN is required when enabling profile security lock.',
        });
      }
      profile.isLockEnabled = true;
    }

    if (dto.isDefault) {
      await this.profileRepository.update({ userId }, { isDefault: false });
      profile.isDefault = true;
    }

    // pinHash is always loaded here; failed-attempt fields are only written by checkPin.
    delete profile.pinFailedAttempts;
    delete profile.pinLockedUntil;
    const saved = await this.profileRepository.save(profile);
    delete saved.pinHash;
    return saved;
  }

  async deleteProfile(
    user: UserEntity,
    profileId: string,
    unlockToken?: string,
  ): Promise<{ message: string }> {
    const userId = user.id;
    this.assertUnlocked(user, await this.findWithPin(userId, profileId), unlockToken);
    const profiles = await this.findAllUserProfiles(userId);

    if (profiles.length <= 1) {
      throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
        message: 'Cannot delete the only active profile. Users must maintain at least one profile.',
      });
    }

    const profileToDelete = profiles.find((p) => p.id === profileId);
    if (!profileToDelete) {
      throw new CustomErrorException(RESPONSE_CODES.PROFILE_NOT_FOUND);
    }

    await this.profileRepository.softDelete({ id: profileId, userId });

    if (profileToDelete.isDefault) {
      const remaining = profiles.filter((p) => p.id !== profileId);
      if (remaining.length > 0) {
        await this.profileRepository.update({ id: remaining[0].id }, { isDefault: true });
      }
    }

    return { message: 'Profile deleted successfully.' };
  }

  async setDefaultProfile(userId: string, profileId: string): Promise<ProfileEntity> {
    return this.profileRepository.manager.transaction(async (manager) => {
      await manager.update(ProfileEntity, { userId }, { isDefault: false });
      const profile = await manager.findOne(ProfileEntity, {
        where: { id: profileId, userId },
      });
      if (!profile) {
        throw new CustomErrorException(RESPONSE_CODES.PROFILE_NOT_FOUND);
      }
      profile.isDefault = true;
      return manager.save(profile);
    });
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

  async uploadAvatar(
    user: UserEntity,
    profileId: string,
    file: Express.Multer.File,
    unlockToken?: string,
  ): Promise<ProfileEntity> {
    this.assertUnlocked(user, await this.findWithPin(user.id, profileId), unlockToken);
    const profile = await this.findProfileById(user.id, profileId);
    const result = await this.uploadService.uploadFile(file, 'profiles/avatars', true);
    profile.avatarUrl = result.url;
    return this.profileRepository.save(profile);
  }
}
