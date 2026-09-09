import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../common/config/config.service';
import { RESPONSE_CODES } from '../../common/constants/response-codes';
import { OtpType } from '../../common/enums/otp-type.enum';
import { CustomErrorException } from '../../common/exceptions/custom-error.exception';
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

@Injectable()
export class ProfilesService {
  constructor(
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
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

    let pinHash: string | undefined;
    if (dto.pin && dto.isLockEnabled) {
      pinHash = await bcrypt.hash(dto.pin, this.configService.saltRoundsPin);
    }

    const profile = this.profileRepository.create({
      userId,
      name: dto.name,
      avatarUrl: dto.avatarUrl,
      country: dto.country.toUpperCase(),
      currency: dto.currency.toUpperCase(),
      isDefault,
      isLockEnabled: dto.isLockEnabled ?? false,
      isBiometricEnabled: dto.isBiometricEnabled ?? false,
      pinHash,
    });

    const savedProfile = await this.profileRepository.save(profile);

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

  async updateProfile(
    userId: string,
    profileId: string,
    dto: UpdateProfileDto,
  ): Promise<ProfileEntity> {
    const profile = await this.findProfileById(userId, profileId);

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
      const txCount = await this.transactionRepository.count({ where: { profileId } });
      if (txCount > 0) {
        throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
          message:
            'Base currency cannot be changed after transactions have been recorded in this profile.',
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

    return this.profileRepository.save(profile);
  }

  async deleteProfile(userId: string, profileId: string): Promise<{ message: string }> {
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

  async verifyPin(
    userId: string,
    profileId: string,
    dto: VerifyPinDto,
  ): Promise<{ valid: boolean }> {
    const profile = await this.findProfileById(userId, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      return { valid: true };
    }

    const isValid = await bcrypt.compare(dto.pin, profile.pinHash);
    if (!isValid) {
      throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS, {
        message: 'Incorrect profile PIN code.',
      });
    }

    return { valid: true };
  }

  async changePin(
    userId: string,
    profileId: string,
    dto: ChangePinDto,
  ): Promise<{ message: string }> {
    const profile = await this.findProfileById(userId, profileId);

    if (profile.pinHash) {
      if (!dto.oldPin) {
        throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
          message: 'Current profile PIN is required to change PIN.',
        });
      }
      const isValid = await bcrypt.compare(dto.oldPin, profile.pinHash);
      if (!isValid) {
        throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS, {
          message: 'Incorrect current profile PIN code.',
        });
      }
    }

    profile.pinHash = await bcrypt.hash(dto.newPin, this.configService.saltRoundsPin);

    profile.isLockEnabled = true;
    await this.profileRepository.save(profile);

    return { message: 'Profile PIN updated successfully.' };
  }

  async forgotPin(user: UserEntity, profileId: string): Promise<{ message: string }> {
    const profile = await this.findProfileById(user.id, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
        message: 'Security PIN lock is not configured on this profile.',
      });
    }

    await this.otpService.generateAndSendOtp(user.email, OtpType.PIN_RESET);

    return { message: RESPONSE_CODES.PIN_RESET_OTP_SENT.defaultMessage };
  }

  async resetPin(
    user: UserEntity,
    profileId: string,
    dto: ResetPinDto,
  ): Promise<{ message: string }> {
    const profile = await this.findProfileById(user.id, profileId);

    if (!profile.isLockEnabled || !profile.pinHash) {
      throw new CustomErrorException(RESPONSE_CODES.BAD_REQUEST, {
        message: 'Security PIN lock is not configured on this profile.',
      });
    }

    await this.otpService.verifyOtp(user.email, dto.code, OtpType.PIN_RESET);

    profile.pinHash = await bcrypt.hash(dto.newPin, this.configService.saltRoundsPin);
    profile.isLockEnabled = true;
    await this.profileRepository.save(profile);

    return { message: RESPONSE_CODES.PIN_RESET_SUCCESS.defaultMessage };
  }

  async uploadAvatar(
    userId: string,
    profileId: string,
    file: Express.Multer.File,
  ): Promise<ProfileEntity> {
    const profile = await this.findProfileById(userId, profileId);
    const result = await this.uploadService.uploadFile(file, 'profiles/avatars');
    profile.avatarUrl = result.url;
    return this.profileRepository.save(profile);
  }
}
