import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { In, Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import { OtpType } from '../../../common/enums/otp-type.enum';
import {
  BadRequestAppException,
  ConflictAppException,
  NotFoundAppException,
  UnauthorizedAppException,
} from '../../../common/exceptions/app.exception';
import { AuthResponse } from '../../../common/interfaces/auth.interface';
import { AttachmentEntity } from '../../../database/entities/attachment.entity';
import { CollectionEntity } from '../../../database/entities/collection.entity';
import { PersonEntity } from '../../../database/entities/person.entity';
import { PlaceEntity } from '../../../database/entities/place.entity';
import { ProfileEntity } from '../../../database/entities/profile.entity';
import { TransactionEntity } from '../../../database/entities/transaction.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { UploadService } from '../../upload/services/upload.service';
import { buildAuthResponse } from '../auth-response.util';
import { DeleteAccountDto } from '../dto/delete-account.dto';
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
    private readonly uploadService: UploadService,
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
      throw new ConflictAppException(ErrorCode.AUTH_USER_ALREADY_EXISTS);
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
        throw new ConflictAppException(ErrorCode.AUTH_USER_ALREADY_EXISTS);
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
      throw new UnauthorizedAppException(ErrorCode.AUTH_INVALID_CREDENTIALS);
    }

    if (!user.passwordHash) {
      throw new BadRequestAppException(ErrorCode.AUTH_OAUTH_PASSWORD_MISSING);
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_INVALID_CREDENTIALS);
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
      throw new UnauthorizedAppException(ErrorCode.AUTH_GOOGLE_EMAIL_NOT_VERIFIED);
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
    // Only verification codes may open a session here; reset codes have their own endpoints.
    await this.otpService.verifyOtp(cleanEmail, dto.code, OtpType.EMAIL_VERIFICATION);

    const user = await this.userRepository.findOne({
      where: { email: cleanEmail },
      relations: { profiles: true },
    });

    if (!user) {
      throw new NotFoundAppException(ErrorCode.AUTH_USER_NOT_FOUND);
    }

    user.emailVerified = true;
    user.lastLoginAt = new Date();
    await this.userRepository.save(user);

    return buildAuthResponse(user, await this.authTokensService.generateTokens(user));
  }

  async resendOtp(dto: ResendOtpDto): Promise<void> {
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
  }

  async getMe(user: UserEntity): Promise<AuthResponse> {
    const freshUser = await this.userRepository.findOne({
      where: { id: user.id },
      relations: { profiles: true },
    });

    if (!freshUser) {
      throw new NotFoundAppException(ErrorCode.AUTH_USER_NOT_FOUND);
    }

    return buildAuthResponse(freshUser);
  }

  /**
   * Erases the user with every profile and all their data, for good. Sessions end with it:
   * the refresh tokens go in the same cascade and the access token no longer finds its user.
   */
  async deleteAccount(user: UserEntity, dto: DeleteAccountDto): Promise<void> {
    // shortcut: a Google-only account has no password to check; ask for an email code when Google sign-in ships.
    if (user.passwordHash && !(await bcrypt.compare(dto.password ?? '', user.passwordHash))) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_CURRENT_PASSWORD_INCORRECT);
    }

    const files = await this.userRepository.manager.transaction(async (manager) => {
      const profiles = await manager.find(ProfileEntity, {
        where: { userId: user.id },
        withDeleted: true,
        select: { id: true, avatarUrl: true },
      });
      const profileId = In(profiles.map((p) => p.id));
      const owned = { where: { profileId }, withDeleted: true } as const;
      // Read before the rows go: the URLs are the only trace of the files.
      const urls = [
        ...profiles.map((p) => p.avatarUrl),
        ...(await manager.find(CollectionEntity, owned)).map((c) => c.image),
        ...(await manager.find(PlaceEntity, owned)).map((p) => p.image),
        ...(await manager.find(PersonEntity, owned)).map((p) => p.image),
        ...(
          await manager.find(AttachmentEntity, {
            where: { transaction: { profileId } },
            withDeleted: true,
          })
        ).map((a) => a.fileUrl),
      ];
      // Entries first: they hold their account with RESTRICT, which would stop the cascade from the profiles.
      if (profiles.length > 0) {
        await manager.delete(TransactionEntity, { profileId });
      }
      await manager.delete(UserEntity, { id: user.id });
      return urls;
    });
    // After the commit and without making the user wait: a file left behind is logged, a file
    // deleted for an account that still exists could not be put back.
    // shortcut: a crash right here leaves the files; add a sweep of unreferenced files if storage grows.
    void this.uploadService.deleteByUrls(files);
  }
}
