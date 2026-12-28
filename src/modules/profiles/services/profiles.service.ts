import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { AccountEntity } from '../../../database/entities/account.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { CurrencyService } from '../../reference/services/currency.service';
import { UploadService } from '../../upload/services/upload.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { ProfilePinService } from './profile-pin.service';

/** PIN columns are select:false; save() can still echo them back, so drop them from responses. */
function stripPinInternals(profile: ProfileEntity): void {
  delete profile.pinHash;
  delete profile.pinFailedAttempts;
  delete profile.pinLockedUntil;
}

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
    const isDefault = dto.isDefault ?? isFirstProfile; // null counts as omitted

    // Validate everything before touching other profiles, so a rejected create changes nothing.
    if (dto.isLockEnabled && !dto.pin) {
      throw new BadRequestAppException(ErrorCode.PROFILE_PIN_REQUIRED);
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

    const savedProfile = await this.profileRepository.manager.transaction(async (manager) => {
      if (isDefault && existingProfiles.length > 0) {
        await manager.update(ProfileEntity, { userId }, { isDefault: false });
      }
      return manager.save(profile);
    });
    stripPinInternals(savedProfile);

    await this.userRepository.update({ id: userId }, { profileCompleted: true });

    return savedProfile;
  }

  async findAllUserProfiles(userId: string): Promise<ProfileEntity[]> {
    return this.profileRepository.find({
      where: { userId },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
  }

  /** The list with what each profile holds, so the app can say what deleting one erases. */
  async findAllWithCounts(
    userId: string,
  ): Promise<(ProfileEntity & { accountCount: number; entryCount: number })[]> {
    const profiles = await this.findAllUserProfiles(userId);
    return Promise.all(
      profiles.map(async (profile) =>
        Object.assign(profile, {
          accountCount: await this.accountRepository.count({ where: { profileId: profile.id } }),
          entryCount: await this.transactionRepository.count({
            where: { profileId: profile.id },
          }),
        }),
      ),
    );
  }

  async findProfileById(userId: string, profileId: string): Promise<ProfileEntity> {
    const profile = await this.profileRepository.findOne({
      where: { id: profileId, userId },
    });

    if (!profile) {
      throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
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
        throw new BadRequestAppException(ErrorCode.PROFILE_BASE_CURRENCY_LOCKED);
      }
      profile.currency = targetCurrency;
    }
    if (dto.pin) {
      if (profile.pinHash) {
        throw new BadRequestAppException(ErrorCode.PROFILE_PIN_ALREADY_SET);
      }
      profile.pinHash = await bcrypt.hash(dto.pin, this.configService.saltRoundsPin);
      profile.isLockEnabled = true;
    } else if (dto.isLockEnabled === false) {
      if (profile.pinHash) {
        throw new BadRequestAppException(ErrorCode.PROFILE_LOCK_REQUIRES_PIN_CHANGE);
      }
      profile.isLockEnabled = false;
    } else if (dto.isLockEnabled === true) {
      if (!profile.pinHash) {
        throw new BadRequestAppException(ErrorCode.PROFILE_PIN_REQUIRED);
      }
      profile.isLockEnabled = true;
    }

    if (dto.isBiometricEnabled != null) profile.isBiometricEnabled = dto.isBiometricEnabled;

    if (dto.isDefault) {
      await this.profileRepository.update({ userId }, { isDefault: false });
      profile.isDefault = true;
    }

    // pinHash is always loaded here; failed-attempt fields are only written by checkPin.
    delete profile.pinFailedAttempts;
    delete profile.pinLockedUntil;
    const saved = await this.profileRepository.save(profile);
    stripPinInternals(saved);
    return saved;
  }

  async deleteProfile(user: UserEntity, profileId: string, unlockToken?: string): Promise<void> {
    const userId = user.id;
    this.profilePinService.assertUnlocked(
      user,
      await this.profilePinService.findWithPin(userId, profileId),
      unlockToken,
    );
    const profiles = await this.findAllUserProfiles(userId);

    if (profiles.length <= 1) {
      throw new BadRequestAppException(ErrorCode.PROFILE_LAST_PROFILE);
    }

    const profileToDelete = profiles.find((p) => p.id === profileId);
    if (!profileToDelete) {
      throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
    }

    await this.profileRepository.softDelete({ id: profileId, userId });

    if (profileToDelete.isDefault) {
      const remaining = profiles.filter((p) => p.id !== profileId);
      if (remaining.length > 0) {
        await this.profileRepository.update({ id: remaining[0].id }, { isDefault: true });
      }
    }
  }

  async setDefaultProfile(userId: string, profileId: string): Promise<ProfileEntity> {
    return this.profileRepository.manager.transaction(async (manager) => {
      await manager.update(ProfileEntity, { userId }, { isDefault: false });
      const profile = await manager.findOne(ProfileEntity, {
        where: { id: profileId, userId },
      });
      if (!profile) {
        throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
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
