import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { DataSource } from 'typeorm';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { AppConfigService } from '../config/config.service';

export interface JwtPayload {
  sub: string;
  email: string;
  tokenVersion?: number;
  type?: 'access' | 'refresh';
  sid?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    readonly configService: AppConfigService,
    private readonly dataSource: DataSource,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req) => req?.cookies?.access_token,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.jwtSecret,
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<UserEntity> {
    // Strict: reset tokens share this secret and carry no `type`, so they must not pass.
    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    const userRepository = this.dataSource.getRepository(UserEntity);
    const user = await userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    if (payload.tokenVersion !== undefined && user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session expired or invalidated');
    }

    if (payload.sid) {
      // Per-device logout: the session's refresh tokens are revoked, so its access tokens die too.
      const live = await this.dataSource
        .getRepository(RefreshTokenEntity)
        .exists({ where: { userId: user.id, sessionId: payload.sid, isRevoked: false } });
      if (!live) throw new UnauthorizedException('Session expired or invalidated');
      user.sessionId = payload.sid;
    }

    return user;
  }
}
