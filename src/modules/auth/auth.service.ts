import * as crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { LessThan, Repository } from 'typeorm';
import { AppConfigService } from '../../common/config/config.service';
import { RESPONSE_CODES } from '../../common/constants/response-codes';
import { OtpType } from '../../common/enums/otp-type.enum';
import { CustomErrorException } from '../../common/exceptions/custom-error.exception';
import { AuthResponse, AuthTokens } from '../../common/interfaces/auth.interface';
import { parseDurationToMs } from '../../common/utils/time.util';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { LinkAccountDto } from './dto/link-account.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { VerifyResetCodeDto } from './dto/verify-reset-code.dto';
import { GoogleAuthService } from './google-auth.service';
import { OtpService } from './otp.service';

// A refresh token presented again within this window is a client racing itself, not theft.
const REFRESH_REUSE_GRACE_MS = 30_000;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokenRepository: Repository<RefreshTokenEntity>,
    private readonly jwtService: JwtService,
    private readonly configService: AppConfigService,
    private readonly otpService: OtpService,
    private readonly googleAuthService: GoogleAuthService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const cleanEmail = dto.email.toLowerCase().trim();

    const existingUser = await this.userRepository.findOne({
      where: { email: cleanEmail },
    });

    if (existingUser) {
      if (existingUser.providers.includes('google') && !existingUser.passwordHash) {
        await this.otpService.generateAndSendOtp(cleanEmail, OtpType.ACCOUNT_LINKING);
        return {
          user: {
            id: existingUser.id,
            email: existingUser.email,
            providers: existingUser.providers,
            emailVerified: existingUser.emailVerified,
            profileCompleted: existingUser.profileCompleted,
          },
          hasProfiles: false,
          requiresOtp: true,
        };
      }
      throw new CustomErrorException(RESPONSE_CODES.USER_ALREADY_EXISTS);
    }

    const passwordHash = await bcrypt.hash(dto.password, this.configService.saltRoundsPassword);

    let user: UserEntity;
    try {
      user = this.userRepository.create({
        email: cleanEmail,
        passwordHash,
        providers: ['email_password'],
        emailVerified: false,
        profileCompleted: false,
      });
      await this.userRepository.save(user);
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        throw new CustomErrorException(RESPONSE_CODES.USER_ALREADY_EXISTS);
      }
      throw error;
    }

    await this.otpService.generateAndSendOtp(cleanEmail, OtpType.EMAIL_VERIFICATION);

    return {
      user: {
        id: user.id,
        email: user.email,
        providers: user.providers,
        emailVerified: false,
        profileCompleted: false,
      },
      hasProfiles: false,
      requiresOtp: true,
    };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const cleanEmail = dto.email.toLowerCase().trim();

    const user = await this.userRepository.findOne({
      where: { email: cleanEmail },
      relations: { profiles: true },
    });

    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS);
    }

    if (!user.passwordHash) {
      throw new CustomErrorException(RESPONSE_CODES.OAUTH_ACCOUNT_PASSWORD_MISSING);
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS);
    }

    if (!user.emailVerified) {
      await this.otpService.generateAndSendOtp(cleanEmail, OtpType.EMAIL_VERIFICATION);
      return {
        user: {
          id: user.id,
          email: user.email,
          providers: user.providers,
          emailVerified: false,
          profileCompleted: user.profileCompleted,
        },
        hasProfiles: false,
        requiresOtp: true,
      };
    }

    user.lastLoginAt = new Date();
    await this.userRepository.save(user);

    return this.buildAuthResponse(user, await this.generateTokens(user));
  }

  async googleAuth(dto: GoogleAuthDto): Promise<AuthResponse> {
    const googlePayload = await this.googleAuthService.verifyIdToken(dto.idToken);
    const { email, sub: googleId } = googlePayload;

    if (!googlePayload.emailVerified) {
      throw new CustomErrorException(RESPONSE_CODES.UNAUTHORIZED, {
        message: 'Google account email is not verified.',
      });
    }

    let user = await this.userRepository.findOne({
      where: [{ googleId }, { email }],
      relations: { profiles: true },
    });

    if (!user) {
      user = this.userRepository.create({
        email,
        googleId,
        providers: ['google'],
        emailVerified: true,
        profileCompleted: false,
        lastLoginAt: new Date(),
      });
      await this.userRepository.save(user);
    } else {
      if (!user.googleId) {
        user.googleId = googleId;
      }
      if (!user.providers.includes('google')) {
        user.providers.push('google');
      }
      if (!user.emailVerified) {
        // Whoever set a password on this unverified account never proved they own the email:
        // drop it, or a pre-registered attacker keeps a working password after the owner arrives.
        user.passwordHash = null;
        user.providers = user.providers.filter((p) => p !== 'email_password');
        user.emailVerified = true;
      }

      user.lastLoginAt = new Date();
      await this.userRepository.save(user);
    }

    return this.buildAuthResponse(user, await this.generateTokens(user));
  }

  async verifyEmail(dto: VerifyOtpDto): Promise<AuthResponse> {
    const cleanEmail = dto.email.toLowerCase().trim();
    const type = dto.type || OtpType.EMAIL_VERIFICATION;

    await this.otpService.verifyOtp(cleanEmail, dto.code, type);

    const user = await this.userRepository.findOne({
      where: { email: cleanEmail },
      relations: { profiles: true },
    });

    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    user.emailVerified = true;
    user.lastLoginAt = new Date();
    await this.userRepository.save(user);

    return this.buildAuthResponse(user, await this.generateTokens(user));
  }

  async resendOtp(dto: ResendOtpDto): Promise<{ message: string }> {
    const cleanEmail = dto.email.toLowerCase().trim();
    const type = dto.type || OtpType.EMAIL_VERIFICATION;

    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });
    // Same answer whether or not we send: the response must not reveal which emails exist.
    const shouldSend =
      user &&
      ((type === OtpType.EMAIL_VERIFICATION && !user.emailVerified) ||
        type === OtpType.PASSWORD_RESET ||
        (type === OtpType.ACCOUNT_LINKING && !user.passwordHash));
    if (shouldSend) {
      await this.sendOtpQuietly(cleanEmail, type);
    }
    return { message: RESPONSE_CODES.OTP_RESEND_SUCCESS.defaultMessage };
  }

  async refreshToken(dto: RefreshTokenDto): Promise<AuthTokens> {
    if (!dto.refreshToken) {
      throw new CustomErrorException(RESPONSE_CODES.UNAUTHORIZED, {
        message: 'Refresh token missing.',
      });
    }

    const tokenValue = dto.refreshToken;
    let payload: { sub: string; email: string; tokenVersion?: number; type: string };
    try {
      payload = this.jwtService.verify(tokenValue, {
        secret: this.configService.jwtRefreshSecret,
        algorithms: ['HS256'],
      });
    } catch {
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Invalid or expired refresh token.',
      });
    }

    if (payload.type !== 'refresh') {
      throw new CustomErrorException(RESPONSE_CODES.UNAUTHORIZED, {
        message: 'Invalid token type for refresh.',
      });
    }

    // Hash incoming refresh token with deterministic SHA-256 for O(1) indexed lookup
    const tokenHash = crypto.createHash('sha256').update(tokenValue).digest('hex');

    const matchedRecord = await this.refreshTokenRepository.findOne({
      where: { tokenHash, userId: payload.sub },
    });

    if (!matchedRecord) {
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Invalid or expired refresh token.',
      });
    }

    if (matchedRecord.expiresAt < new Date()) {
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Refresh token has expired.',
      });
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
        throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
          message: 'Refresh token already used. All sessions revoked for security.',
        });
      }
      // A parallel request from the same client just rotated it; that one carries the new tokens.
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Refresh token already rotated.',
      });
    }

    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    return await this.generateTokens(user, matchedRecord.sessionId ?? undefined);
  }

  async logout(userId: string, sessionId?: string): Promise<{ message: string }> {
    // Only this device's session. Tokens without a session id predate sessions: end them all.
    await this.refreshTokenRepository.update(
      sessionId ? { userId, sessionId } : { userId, isRevoked: false },
      { isRevoked: true },
    );
    return { message: 'Logged out successfully.' };
  }

  async logoutAll(userId: string): Promise<{ message: string }> {
    await this.refreshTokenRepository.update({ userId }, { isRevoked: true });
    await this.userRepository.increment({ id: userId }, 'tokenVersion', 1);
    return { message: 'Logged out from all devices.' };
  }

  async changePassword(user: UserEntity, dto: ChangePasswordDto): Promise<{ message: string }> {
    if (!user.passwordHash) {
      throw new CustomErrorException(RESPONSE_CODES.CANNOT_CHANGE_OAUTH_PASSWORD);
    }

    const isValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isValid) {
      throw new CustomErrorException(RESPONSE_CODES.INVALID_CREDENTIALS, {
        message: 'Current password is incorrect.',
      });
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, this.configService.saltRoundsPassword);
    await this.userRepository.save(user);

    await this.logoutAll(user.id);
    return {
      message: 'Password updated successfully. Please log in again with your new password.',
    };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const cleanEmail = dto.email.toLowerCase().trim();
    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });

    if (user) {
      await this.sendOtpQuietly(cleanEmail, OtpType.PASSWORD_RESET);
    }
    return { message: 'If an account exists for this email, a reset code has been sent.' };
  }

  async verifyResetCode(dto: VerifyResetCodeDto): Promise<{ message: string; resetToken: string }> {
    const cleanEmail = dto.email.toLowerCase().trim();

    await this.otpService.verifyOtp(cleanEmail, dto.code, OtpType.PASSWORD_RESET);

    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });
    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    const resetToken = this.jwtService.sign(
      {
        sub: user.id,
        email: cleanEmail,
        purpose: 'password_reset',
        tokenVersion: user.tokenVersion,
      },
      {
        secret: this.configService.jwtSecret,
        expiresIn: '15m',
      },
    );

    return {
      message: 'Reset code verified successfully.',
      resetToken,
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    let payload: { sub: string; email: string; purpose: string; tokenVersion?: number };

    try {
      payload = this.jwtService.verify<{
        sub: string;
        email: string;
        purpose: string;
        tokenVersion?: number;
      }>(dto.resetToken, {
        secret: this.configService.jwtSecret,
      });

      if (payload.purpose !== 'password_reset') {
        throw new CustomErrorException(RESPONSE_CODES.UNAUTHORIZED, {
          message: 'Invalid reset token purpose.',
        });
      }
    } catch (err) {
      if (err instanceof CustomErrorException) throw err;
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Reset session expired or invalid. Please request a new code.',
      });
    }

    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }
    // Single use: a successful reset bumps tokenVersion (logoutAll), which voids this token.
    if (payload.tokenVersion !== user.tokenVersion) {
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Reset session expired or invalid. Please request a new code.',
      });
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, this.configService.saltRoundsPassword);
    await this.userRepository.save(user);

    await this.logoutAll(user.id);
    return { message: 'Password reset successfully. You can now log in with your new password.' };
  }

  async linkAccount(dto: LinkAccountDto): Promise<AuthResponse> {
    const cleanEmail = dto.email.toLowerCase().trim();

    await this.otpService.verifyOtp(cleanEmail, dto.code, OtpType.ACCOUNT_LINKING);

    const user = await this.userRepository.findOne({
      where: { email: cleanEmail },
      relations: { profiles: true },
    });

    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    user.passwordHash = await bcrypt.hash(dto.password, this.configService.saltRoundsPassword);
    if (!user.providers.includes('email_password')) {
      user.providers.push('email_password');
    }
    user.emailVerified = true;
    // A new credential was set: end every existing session before issuing fresh tokens.
    user.tokenVersion += 1;
    await this.refreshTokenRepository.update({ userId: user.id }, { isRevoked: true });
    await this.userRepository.save(user);

    return this.buildAuthResponse(user, await this.generateTokens(user));
  }

  async getMe(user: UserEntity): Promise<AuthResponse> {
    const freshUser = await this.userRepository.findOne({
      where: { id: user.id },
      relations: { profiles: true },
    });

    if (!freshUser) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    return this.buildAuthResponse(freshUser);
  }

  /** Public OTP endpoints: a cooldown error would reveal that the email exists, so drop it. */
  private async sendOtpQuietly(email: string, type: OtpType): Promise<void> {
    try {
      await this.otpService.generateAndSendOtp(email, type);
    } catch (err) {
      if (!(err instanceof CustomErrorException && err.getStatus() === 429)) throw err;
    }
  }

  private buildAuthResponse(user: UserEntity, tokens?: AuthTokens): AuthResponse {
    const activeProfiles = (user.profiles ?? []).filter((p) => !p.deletedAt);
    const defaultProfile = activeProfiles.find((p) => p.isDefault) || activeProfiles[0];

    return {
      user: {
        id: user.id,
        email: user.email,
        providers: user.providers,
        emailVerified: user.emailVerified,
        profileCompleted: user.profileCompleted,
      },
      ...(tokens && { tokens }),
      hasProfiles: activeProfiles.length > 0,
      defaultProfileId: defaultProfile?.id,
    };
  }

  private async generateTokens(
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
