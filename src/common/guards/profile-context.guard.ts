import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { DataSource } from 'typeorm';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { AppConfigService } from '../config/config.service';
import { ErrorCode } from '../constants/error-codes';
import {
  AppException,
  BadRequestAppException,
  ForbiddenAppException,
  UnauthorizedAppException,
} from '../exceptions/app.exception';
import { isProfileUnlockValid } from '../utils/profile-unlock.util';

@Injectable()
export class ProfileContextGuard implements CanActivate {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as UserEntity;

    if (!user) {
      throw new UnauthorizedAppException(ErrorCode.UNAUTHORIZED);
    }

    const headerVal = request.headers['x-profile-id'] || request.headers['X-Profile-ID'];
    const profileId = Array.isArray(headerVal) ? headerVal[0] : headerVal;

    if (!profileId) {
      throw new BadRequestAppException(ErrorCode.PROFILE_HEADER_MISSING);
    }
    if (!isUUID(profileId)) {
      throw new ForbiddenAppException(ErrorCode.PROFILE_ACCESS_DENIED);
    }

    const profile = await this.dataSource
      .getRepository(ProfileEntity)
      .createQueryBuilder('profile')
      .addSelect('profile.pinHash')
      .where('profile.id = :profileId AND profile.userId = :userId', { profileId, userId: user.id })
      .getOne();

    if (!profile) {
      throw new ForbiddenAppException(ErrorCode.PROFILE_ACCESS_DENIED);
    }

    if (profile.isLockEnabled && profile.pinHash) {
      const unlocked = isProfileUnlockValid(
        request.headers['x-profile-unlock'],
        this.configService.jwtSecret,
        user.id,
        user.sessionId,
        profile.id,
        profile.pinHash,
      );
      if (!unlocked) throw new AppException(ErrorCode.PROFILE_LOCKED, HttpStatus.LOCKED);
    }
    delete profile.pinHash;

    request.profileId = profile.id;
    request.profile = profile;
    return true;
  }
}
