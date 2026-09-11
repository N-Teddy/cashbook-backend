import * as crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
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

    const tokens = await this.generateTokens(user);

    const activeProfiles = user.profiles ? user.profiles.filter((p) => !p.deletedAt) : [];
    const defaultProfile = activeProfiles.find((p) => p.isDefault) || activeProfiles[0];

    return {
      user: {
        id: user.id,
        email: user.email,
        providers: user.providers,
        emailVerified: user.emailVerified,
        profileCompleted: user.profileCompleted,
      },
      tokens,
      hasProfiles: activeProfiles.length > 0,
      defaultProfileId: defaultProfile?.id,
    };
  }

  async googleAuth(dto: GoogleAuthDto): Promise<AuthResponse> {
    const googlePayload = await this.googleAuthService.verifyIdToken(dto.idToken);
    const { email, sub: googleId } = googlePayload;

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
        user.emailVerified = true;
      }

      user.lastLoginAt = new Date();
      await this.userRepository.save(user);
    }

    const tokens = await this.generateTokens(user);

    const activeProfiles = user.profiles ? user.profiles.filter((p) => !p.deletedAt) : [];
    const defaultProfile = activeProfiles.find((p) => p.isDefault) || activeProfiles[0];

    return {
      user: {
        id: user.id,
        email: user.email,
        providers: user.providers,
        emailVerified: user.emailVerified,
        profileCompleted: user.profileCompleted,
      },
      tokens,
      hasProfiles: activeProfiles.length > 0,
      defaultProfileId: defaultProfile?.id,
    };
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

    const tokens = await this.generateTokens(user);

    const activeProfiles = user.profiles ? user.profiles.filter((p) => !p.deletedAt) : [];
    const defaultProfile = activeProfiles.find((p) => p.isDefault) || activeProfiles[0];

    return {
      user: {
        id: user.id,
        email: user.email,
        providers: user.providers,
        emailVerified: true,
        profileCompleted: user.profileCompleted,
      },
      tokens,
      hasProfiles: activeProfiles.length > 0,
      defaultProfileId: defaultProfile?.id,
    };
  }

  async resendOtp(dto: ResendOtpDto): Promise<{ message: string }> {
    const cleanEmail = dto.email.toLowerCase().trim();
    const type = dto.type || OtpType.EMAIL_VERIFICATION;

    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });
    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    await this.otpService.generateAndSendOtp(cleanEmail, type);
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

    if (matchedRecord.isRevoked) {
      // Possible token reuse attack — revoke all sessions for safety and bump tokenVersion
      await this.refreshTokenRepository.update({ userId: payload.sub }, { isRevoked: true });
      await this.userRepository.increment({ id: payload.sub }, 'tokenVersion', 1);
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Refresh token already used. All sessions revoked for security.',
      });
    }

    if (matchedRecord.expiresAt < new Date()) {
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Refresh token has expired.',
      });
    }

    // Revoke the used token (rotation)
    matchedRecord.isRevoked = true;
    await this.refreshTokenRepository.save(matchedRecord);

    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    return await this.generateTokens(user);
  }

  async logout(userId: string): Promise<{ message: string }> {
    await this.refreshTokenRepository.update({ userId, isRevoked: false }, { isRevoked: true });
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

    if (!user) {
      return { message: 'If an account exists for this email, a reset code has been sent.' };
    }

    await this.otpService.generateAndSendOtp(cleanEmail, OtpType.PASSWORD_RESET);
    return { message: 'Password reset code has been sent to your email.' };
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
    let payload: { sub: string; email: string; purpose: string };

    try {
      payload = this.jwtService.verify<{
        sub: string;
        email: string;
        purpose: string;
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
    await this.userRepository.save(user);

    const tokens = await this.generateTokens(user);

    const activeProfiles = user.profiles ? user.profiles.filter((p) => !p.deletedAt) : [];
    const defaultProfile = activeProfiles.find((p) => p.isDefault) || activeProfiles[0];

    return {
      user: {
        id: user.id,
        email: user.email,
        providers: user.providers,
        emailVerified: true,
        profileCompleted: user.profileCompleted,
      },
      tokens,
      hasProfiles: activeProfiles.length > 0,
      defaultProfileId: defaultProfile?.id,
    };
  }

  async getMe(user: UserEntity): Promise<AuthResponse> {
    const freshUser = await this.userRepository.findOne({
      where: { id: user.id },
      relations: { profiles: true },
    });

    if (!freshUser) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    const activeProfiles = freshUser.profiles ? freshUser.profiles.filter((p) => !p.deletedAt) : [];
    const defaultProfile = activeProfiles.find((p) => p.isDefault) || activeProfiles[0];

    return {
      user: {
        id: freshUser.id,
        email: freshUser.email,
        providers: freshUser.providers,
        emailVerified: freshUser.emailVerified,
        profileCompleted: freshUser.profileCompleted,
      },
      hasProfiles: activeProfiles.length > 0,
      defaultProfileId: defaultProfile?.id,
    };
  }

  private async generateTokens(user: UserEntity): Promise<AuthTokens> {
    // Clean up old revoked tokens for this user
    await this.refreshTokenRepository.delete({ userId: user.id, isRevoked: true });

    const payload = {
      sub: user.id,
      email: user.email,
      tokenVersion: user.tokenVersion,
      type: 'access',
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
      expiresAt,
      isRevoked: false,
    });

    await this.refreshTokenRepository.save(refreshTokenEntity);

    return { accessToken, refreshToken };
  }
}
