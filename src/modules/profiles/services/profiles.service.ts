import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { RESPONSE_CODES } from '../../../common/constants/response-codes';
import { CustomErrorException } from '../../../common/exceptions/custom-error.exception';
import { AccountEntity } from '../../../database/entities/account.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { CurrencyService } from '../../reference/services/currency.service';
import { UploadService } from '../../upload/services/upload.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { ProfilePinService } from './profile-pin.service';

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
    private readonly profilePinService: ProfilePinService,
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

  async updateProfile(
    user: UserEntity,
    profileId: string,
    dto: UpdateProfileDto,
    unlockToken?: string,
  ): Promise<ProfileEntity> {
    const userId = user.id;
    const profile = await this.profilePinService.findWithPin(userId, profileId);
    this.profilePinService.assertUnlocked(user, profile, unlockToken);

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
    this.profilePinService.assertUnlocked(
      user,
      await this.profilePinService.findWithPin(userId, profileId),
      unlockToken,
    );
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

  async uploadAvatar(
    user: UserEntity,
    profileId: string,
    file: Express.Multer.File,
    unlockToken?: string,
  ): Promise<ProfileEntity> {
    this.profilePinService.assertUnlocked(
      user,
      await this.profilePinService.findWithPin(user.id, profileId),
      unlockToken,
    );
    const profile = await this.findProfileById(user.id, profileId);
    const result = await this.uploadService.uploadFile(file, 'profiles/avatars', true);
    profile.avatarUrl = result.url;
    return this.profileRepository.save(profile);
  }
}
