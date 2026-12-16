import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { RESPONSE_CODES } from '../../../common/constants/response-codes';
import { OtpType } from '../../../common/enums/otp-type.enum';
import { CustomErrorException } from '../../../common/exceptions/custom-error.exception';
import { AuthResponse } from '../../../common/interfaces/auth.interface';
import { UserEntity } from '../../../database/entities/user.entity';
import { buildAuthResponse } from '../auth-response.util';
import { GoogleAuthDto } from '../dto/google-auth.dto';
import { LoginDto } from '../dto/login.dto';
import { RegisterDto } from '../dto/register.dto';
import { ResendOtpDto } from '../dto/resend-otp.dto';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { AuthTokensService } from './auth-tokens.service';
import { GoogleAuthService } from './google-auth.service';
import { OtpService } from './otp.service';

/** Sign-up and sign-in: registration, password and Google login, email verification, current user. */
@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    private readonly configService: AppConfigService,
    private readonly otpService: OtpService,
    private readonly googleAuthService: GoogleAuthService,
    private readonly authTokensService: AuthTokensService,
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

    return buildAuthResponse(user, await this.authTokensService.generateTokens(user));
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

    return buildAuthResponse(user, await this.authTokensService.generateTokens(user));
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

    return buildAuthResponse(user, await this.authTokensService.generateTokens(user));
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
      await this.otpService.sendQuietly(cleanEmail, type);
    }
    return { message: RESPONSE_CODES.OTP_RESEND_SUCCESS.defaultMessage };
  }

  async getMe(user: UserEntity): Promise<AuthResponse> {
    const freshUser = await this.userRepository.findOne({
      where: { id: user.id },
      relations: { profiles: true },
    });

    if (!freshUser) {
      throw new CustomErrorException(RESPONSE_CODES.USER_NOT_FOUND);
    }

    return buildAuthResponse(freshUser);
  }
}
