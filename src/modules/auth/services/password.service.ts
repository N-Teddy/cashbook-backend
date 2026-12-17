import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import { OtpType } from '../../../common/enums/otp-type.enum';
import {
  AppException,
  BadRequestAppException,
  NotFoundAppException,
  UnauthorizedAppException,
} from '../../../common/exceptions/app.exception';
import { AuthResponse } from '../../../common/interfaces/auth.interface';
import { RefreshTokenEntity } from '../../../database/entities/refresh-token.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { buildAuthResponse } from '../auth-response.util';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';
import { LinkAccountDto } from '../dto/link-account.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { VerifyResetCodeDto } from '../dto/verify-reset-code.dto';
import { AuthTokensService } from './auth-tokens.service';
import { OtpService } from './otp.service';

/** Password lifecycle: change, forgot/reset, and setting one on a Google account (linking). */
@Injectable()
export class PasswordService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokenRepository: Repository<RefreshTokenEntity>,
    private readonly jwtService: JwtService,
    private readonly configService: AppConfigService,
    private readonly otpService: OtpService,
    private readonly authTokensService: AuthTokensService,
  ) {}

  async changePassword(user: UserEntity, dto: ChangePasswordDto): Promise<void> {
    if (!user.passwordHash) {
      throw new BadRequestAppException(ErrorCode.AUTH_CANNOT_CHANGE_OAUTH_PASSWORD);
    }

    const isValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isValid) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_CURRENT_PASSWORD_INCORRECT);
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, this.configService.saltRoundsPassword);
    await this.userRepository.save(user);

    await this.authTokensService.logoutAll(user.id);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const cleanEmail = dto.email.toLowerCase().trim();
    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });

    if (user) {
      await this.otpService.sendQuietly(cleanEmail, OtpType.PASSWORD_RESET);
    }
  }

  async verifyResetCode(dto: VerifyResetCodeDto): Promise<{ resetToken: string }> {
    const cleanEmail = dto.email.toLowerCase().trim();

    await this.otpService.verifyOtp(cleanEmail, dto.code, OtpType.PASSWORD_RESET);

    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });
    if (!user) {
      throw new NotFoundAppException(ErrorCode.AUTH_USER_NOT_FOUND);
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

    return { resetToken };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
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
        throw new UnauthorizedAppException(ErrorCode.AUTH_RESET_SESSION_INVALID);
      }
    } catch (err) {
      if (err instanceof AppException) throw err;
      throw new UnauthorizedAppException(ErrorCode.AUTH_RESET_SESSION_INVALID);
    }

    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user) {
      throw new NotFoundAppException(ErrorCode.AUTH_USER_NOT_FOUND);
    }
    // Single use: a successful reset bumps tokenVersion (logoutAll), which voids this token.
    if (payload.tokenVersion !== user.tokenVersion) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_RESET_SESSION_INVALID);
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, this.configService.saltRoundsPassword);
    await this.userRepository.save(user);

    await this.authTokensService.logoutAll(user.id);
  }

  async linkAccount(dto: LinkAccountDto): Promise<AuthResponse> {
    const cleanEmail = dto.email.toLowerCase().trim();

    await this.otpService.verifyOtp(cleanEmail, dto.code, OtpType.ACCOUNT_LINKING);

    const user = await this.userRepository.findOne({
      where: { email: cleanEmail },
      relations: { profiles: true },
    });

    if (!user) {
      throw new NotFoundAppException(ErrorCode.AUTH_USER_NOT_FOUND);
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

    return buildAuthResponse(user, await this.authTokensService.generateTokens(user));
  }
}
