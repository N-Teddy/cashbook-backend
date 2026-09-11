import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AppConfigService } from '../../common/config/config.service';
import { RESPONSE_CODES } from '../../common/constants/response-codes';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CustomErrorException } from '../../common/exceptions/custom-error.exception';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthResponse, AuthTokens } from '../../common/interfaces/auth.interface';
import { UserEntity } from '../../database/entities/user.entity';
import { AuthService } from './auth.service';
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

@ApiTags('Authentication')
@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: AppConfigService,
  ) {}

  private setAuthCookies(res: Response, tokens?: AuthTokens) {
    if (!tokens) return;
    const cookiePath = `/${this.configService.globalPrefix}/auth`;
    res.cookie('access_token', tokens.accessToken, {
      httpOnly: true,
      secure: this.configService.isProduction,
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      secure: this.configService.isProduction,
      sameSite: 'lax',
      path: cookiePath,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }

  private clearAuthCookies(res: Response) {
    const cookiePath = `/${this.configService.globalPrefix}/auth`;
    res.clearCookie('access_token');
    res.clearCookie('refresh_token', { path: cookiePath });
  }

  @Public()
  @Post('register')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @ApiOperation({ summary: 'Register a new user with Email & Password' })
  @ApiResponse({ status: 201, description: 'Registration initiated. OTP sent to email.' })
  async register(@Body() dto: RegisterDto): Promise<AuthResponse> {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with Email & Password' })
  @ApiResponse({ status: 200, description: 'Login successful or OTP required.' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.login(dto);
    this.setAuthCookies(res, result.tokens);
    return result;
  }

  @Public()
  @Post('google')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate / Sign up with Google OAuth ID Token' })
  @ApiResponse({ status: 200, description: 'Google authentication successful.' })
  async googleAuth(
    @Body() dto: GoogleAuthDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.googleAuth(dto);
    this.setAuthCookies(res, result.tokens);
    return result;
  }

  @Public()
  @Post('verify-email')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email ownership with 6-digit OTP code' })
  @ApiResponse({ status: 200, description: 'Email verified successfully. Returns JWT tokens.' })
  async verifyEmail(
    @Body() dto: VerifyOtpDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.verifyEmail(dto);
    this.setAuthCookies(res, result.tokens);
    return result;
  }

  @Public()
  @Post('resend-otp')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend OTP verification code' })
  @ApiResponse({ status: 200, description: 'New OTP code sent.' })
  async resendOtp(@Body() dto: ResendOtpDto): Promise<{ message: string }> {
    return this.authService.resendOtp(dto);
  }

  @Public()
  @Post('refresh')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token using refresh token cookie or body' })
  @ApiResponse({ status: 200, description: 'New JWT access & refresh tokens issued.' })
  async refreshToken(
    @Req() req: Request,
    @Body() dto: RefreshTokenDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokens> {
    const refreshTokenValue = dto.refreshToken || req?.cookies?.refresh_token;
    if (!refreshTokenValue) {
      throw new CustomErrorException(RESPONSE_CODES.UNAUTHORIZED, {
        message: 'Refresh token missing.',
      });
    }
    const tokens = await this.authService.refreshToken({ refreshToken: refreshTokenValue });
    this.setAuthCookies(res, tokens);
    return tokens;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Logout and revoke active refresh session' })
  @ApiResponse({ status: 200, description: 'Session revoked successfully.' })
  async logout(
    @CurrentUser() user: UserEntity,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    this.clearAuthCookies(res);
    return this.authService.logout(user.id);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Logout from all active devices and revoke all sessions' })
  @ApiResponse({ status: 200, description: 'All sessions revoked.' })
  async logoutAll(
    @CurrentUser() user: UserEntity,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    this.clearAuthCookies(res);
    return this.authService.logoutAll(user.id);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Change password for authenticated user' })
  @ApiResponse({ status: 200, description: 'Password changed successfully.' })
  async changePassword(
    @CurrentUser() user: UserEntity,
    @Body() dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.changePassword(user, dto);
  }

  @Public()
  @Post('forgot-password')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset OTP code' })
  @ApiResponse({ status: 200, description: 'Password reset OTP dispatched.' })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ message: string }> {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('verify-reset-code')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify password reset OTP code and receive a reset token' })
  @ApiResponse({
    status: 200,
    description: 'Reset code verified successfully. Reset token issued.',
  })
  async verifyResetCode(
    @Body() dto: VerifyResetCodeDto,
  ): Promise<{ message: string; resetToken: string }> {
    return this.authService.verifyResetCode(dto);
  }

  @Public()
  @Post('reset-password')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with OTP code' })
  @ApiResponse({ status: 200, description: 'Password reset successfully.' })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<{ message: string }> {
    return this.authService.resetPassword(dto);
  }

  @Public()
  @Post('link-account')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Link email/password credentials to existing Google account via OTP' })
  @ApiResponse({ status: 200, description: 'Account linked successfully.' })
  async linkAccount(
    @Body() dto: LinkAccountDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.linkAccount(dto);
    this.setAuthCookies(res, result.tokens);
    return result;
  }

  @Get('me')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get details of authenticated user and profile state' })
  @ApiResponse({ status: 200, description: 'User account details.' })
  async getMe(@CurrentUser() user: UserEntity): Promise<AuthResponse> {
    return this.authService.getMe(user);
  }
}
