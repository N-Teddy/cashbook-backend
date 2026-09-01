import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserEntity } from '../../database/entities/user.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { OtpType } from '../../common/enums/otp-type.enum';
import { AppConfigService } from '../../common/config/config.service';
import { OtpService } from './otp.service';
import { GoogleAuthService } from './google-auth.service';
import { AppEventsService } from '../../common/events/events.service';
import { APP_EVENTS } from '../../common/events/app-events';
import { CustomErrorException } from '../../common/exceptions/custom-error.exception';
import { RESPONSE_CODES } from '../../common/constants/response-codes';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { LinkAccountDto } from './dto/link-account.dto';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    providers: string[];
    emailVerified: boolean;
    profileCompleted: boolean;
  };
  tokens?: AuthTokens;
  hasProfiles: boolean;
  hasAccounts?: boolean;
  defaultProfileId?: string;
  requiresOtp?: boolean;
}

function parseDurationToMs(durationStr: string): number {
  const match = durationStr.match(/^(\d+)([smhd])$/);
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const value = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return value * 1000;
  }
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokenRepository: Repository<RefreshTokenEntity>,
    private readonly jwtService: JwtService,
    private readonly configService: AppConfigService,
    private readonly otpService: OtpService,
    private readonly googleAuthService: GoogleAuthService,
    private readonly eventsService: AppEventsService,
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
    } catch (error: any) {
      if (error.code === '23505') {
        throw new CustomErrorException(RESPONSE_CODES.USER_ALREADY_EXISTS);
      }
      throw error;
    }

    this.eventsService.emit(APP_EVENTS.USER_REGISTERED, {
      userId: user.id,
      email: user.email,
      timestamp: new Date(),
    });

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

    const tokens = await this.generateTokens(user.id, user.email);

    this.eventsService.emit(APP_EVENTS.USER_LOGGED_IN, {
      userId: user.id,
      email: user.email,
      timestamp: new Date(),
    });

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

      this.eventsService.emit(APP_EVENTS.USER_REGISTERED, {
        userId: user.id,
        email: user.email,
        timestamp: new Date(),
      });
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

    const tokens = await this.generateTokens(user.id, user.email);

    this.eventsService.emit(APP_EVENTS.USER_LOGGED_IN, {
      userId: user.id,
      email: user.email,
      timestamp: new Date(),
    });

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

    const tokens = await this.generateTokens(user.id, user.email);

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
    let payload: any;
    try {
      payload = this.jwtService.verify(dto.refreshToken, {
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

    // Find all non-revoked tokens for this user and verify the hash
    const tokenRecords = await this.refreshTokenRepository.find({
      where: { userId: payload.sub, isRevoked: false },
    });

    let matchedRecord: RefreshTokenEntity | null = null;
    for (const record of tokenRecords) {
      if (record.expiresAt >= new Date()) {
        const isMatch = await bcrypt.compare(dto.refreshToken, record.tokenHash);
        if (isMatch) {
          matchedRecord = record;
          break;
        }
      }
    }

    if (!matchedRecord) {
      // Possible token reuse attack — revoke all tokens for safety
      await this.refreshTokenRepository.update(
        { userId: payload.sub },
        { isRevoked: true },
      );
      throw new CustomErrorException(RESPONSE_CODES.TOKEN_EXPIRED, {
        message: 'Refresh token invalid or already used. All sessions revoked for security.',
      });
    }

    // Revoke the used token (rotation)
    matchedRecord.isRevoked = true;
    await this.refreshTokenRepository.save(matchedRecord);

    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    return await this.generateTokens(user.id, user.email);
  }

  async logout(userId: string): Promise<{ message: string }> {
    await this.refreshTokenRepository.update(
      { userId, isRevoked: false },
      { isRevoked: true },
    );
    return { message: 'Logged out successfully.' };
  }

  async logoutAll(userId: string): Promise<{ message: string }> {
    await this.refreshTokenRepository.update({ userId }, { isRevoked: true });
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
    return { message: 'Password updated successfully. Please log in again with your new password.' };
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

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const cleanEmail = dto.email.toLowerCase().trim();

    await this.otpService.verifyOtp(cleanEmail, dto.code, OtpType.PASSWORD_RESET);

    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });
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

    const tokens = await this.generateTokens(user.id, user.email);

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

    const activeProfiles = freshUser.profiles
      ? freshUser.profiles.filter((p) => !p.deletedAt)
      : [];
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

  private async generateTokens(userId: string, email: string): Promise<AuthTokens> {
    // Clean up old revoked tokens for this user
    await this.refreshTokenRepository.delete({ userId, isRevoked: true });

    const payload = { sub: userId, email, type: 'access' };
    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.jwtSecret,
      expiresIn: this.configService.jwtExpiration as any,
      algorithm: 'HS256',
    });

    const refreshPayload = { sub: userId, email, type: 'refresh' };
    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: this.configService.jwtRefreshSecret,
      expiresIn: this.configService.jwtRefreshExpiration as any,
      algorithm: 'HS256',
    });

    const tokenHash = await bcrypt.hash(refreshToken, this.configService.saltRoundsPassword);
    const refreshDurationMs = parseDurationToMs(this.configService.jwtRefreshExpiration);
    const expiresAt = new Date(Date.now() + refreshDurationMs);

    const refreshTokenEntity = this.refreshTokenRepository.create({
      userId,
      tokenHash,
      expiresAt,
      isRevoked: false,
    });

    await this.refreshTokenRepository.save(refreshTokenEntity);

    return { accessToken, refreshToken };
  }
}
