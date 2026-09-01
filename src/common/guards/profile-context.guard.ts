import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { CustomErrorException } from '../exceptions/custom-error.exception';
import { RESPONSE_CODES } from '../constants/response-codes';

@Injectable()
export class ProfileContextGuard implements CanActivate {
  constructor(private readonly dataSource: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as UserEntity;

    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.UNAUTHORIZED);
    }

    const headerVal =
      request.headers['x-profile-id'] || request.headers['X-Profile-ID'];
    const profileId = Array.isArray(headerVal) ? headerVal[0] : headerVal;

    if (!profileId) {
      throw new CustomErrorException(RESPONSE_CODES.PROFILE_HEADER_MISSING);
    }

    const profileRepo = this.dataSource.getRepository(ProfileEntity);
    const profile = await profileRepo.findOne({
      where: { id: profileId, userId: user.id },
    });

    if (!profile) {
      throw new CustomErrorException(RESPONSE_CODES.PROFILE_ACCESS_DENIED);
    }

    request.profileId = profile.id;
    request.profile = profile;
    return true;
  }
}
