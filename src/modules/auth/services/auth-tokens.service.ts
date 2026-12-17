import * as crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import {
  NotFoundAppException,
  UnauthorizedAppException,
} from '../../../common/exceptions/app.exception';
import { AuthTokens } from '../../../common/interfaces/auth.interface';
import { parseDurationToMs } from '../../../common/utils/time.util';
import { RefreshTokenEntity } from '../../../database/entities/refresh-token.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { RefreshTokenDto } from '../dto/refresh-token.dto';

// A refresh token presented again within this window is a client racing itself, not theft.
const REFRESH_REUSE_GRACE_MS = 30_000;

/** Issues, rotates and revokes access/refresh tokens (login sessions). */
@Injectable()
export class AuthTokensService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokenRepository: Repository<RefreshTokenEntity>,
    private readonly jwtService: JwtService,
    private readonly configService: AppConfigService,
  ) {}

  async refreshToken(dto: RefreshTokenDto): Promise<AuthTokens> {
    if (!dto.refreshToken) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_MISSING);
    }

    const tokenValue = dto.refreshToken;
    let payload: { sub: string; email: string; tokenVersion?: number; type: string };
    try {
      payload = this.jwtService.verify(tokenValue, {
        secret: this.configService.jwtRefreshSecret,
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }

    // Hash incoming refresh token with deterministic SHA-256 for O(1) indexed lookup
    const tokenHash = crypto.createHash('sha256').update(tokenValue).digest('hex');

    const matchedRecord = await this.refreshTokenRepository.findOne({
      where: { tokenHash, userId: payload.sub },
    });

    if (!matchedRecord) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }

    if (matchedRecord.expiresAt < new Date()) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }

    // Atomic claim: of several parallel refreshes with this token, exactly one wins.
    const claim = await this.refreshTokenRepository.update(
      { id: matchedRecord.id, isRevoked: false },
      { isRevoked: true },
    );

    if (!claim.affected) {
      const usedLongAgo =
        matchedRecord.isRevoked &&
        matchedRecord.updatedAt.getTime() < Date.now() - REFRESH_REUSE_GRACE_MS;
      if (usedLongAgo) {
        // Reuse well after rotation: likely a stolen token. Revoke every session.
        await this.refreshTokenRepository.update({ userId: payload.sub }, { isRevoked: true });
        await this.userRepository.increment({ id: payload.sub }, 'tokenVersion', 1);
        throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_REUSED);
      }
      // A parallel request from the same client just rotated it; that one carries the new tokens.
      throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }

    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user) {
      throw new NotFoundAppException(ErrorCode.AUTH_USER_NOT_FOUND);
    }

    return await this.generateTokens(user, matchedRecord.sessionId ?? undefined);
  }

  async logout(userId: string, sessionId?: string): Promise<void> {
    // Only this device's session. Tokens without a session id predate sessions: end them all.
    await this.refreshTokenRepository.update(
      sessionId ? { userId, sessionId } : { userId, isRevoked: false },
      { isRevoked: true },
    );
  }

  async logoutAll(userId: string): Promise<void> {
    await this.refreshTokenRepository.update({ userId }, { isRevoked: true });
    await this.userRepository.increment({ id: userId }, 'tokenVersion', 1);
  }

  async generateTokens(
    user: UserEntity,
    sessionId: string = crypto.randomUUID(),
  ): Promise<AuthTokens> {
    // Keep revoked tokens until expiry: reuse detection in refreshToken() needs them.
    await this.refreshTokenRepository.delete({ userId: user.id, expiresAt: LessThan(new Date()) });

    const payload = {
      sub: user.id,
      email: user.email,
      tokenVersion: user.tokenVersion,
      type: 'access',
      sid: sessionId,
      jti: crypto.randomUUID(),
    };
    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.jwtSecret,
      expiresIn: this.configService.jwtExpiration as unknown as number,
      algorithm: 'HS256',
    });

    const refreshPayload = {
      sub: user.id,
      email: user.email,
      tokenVersion: user.tokenVersion,
      type: 'refresh',
      jti: crypto.randomUUID(),
    };
    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: this.configService.jwtRefreshSecret,
      expiresIn: this.configService.jwtRefreshExpiration as unknown as number,
      algorithm: 'HS256',
    });

    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const refreshDurationMs = parseDurationToMs(this.configService.jwtRefreshExpiration);
    const expiresAt = new Date(Date.now() + refreshDurationMs);

    const refreshTokenEntity = this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash,
      sessionId,
      expiresAt,
      isRevoked: false,
    });

    await this.refreshTokenRepository.save(refreshTokenEntity);

    return { accessToken, refreshToken };
  }
}
