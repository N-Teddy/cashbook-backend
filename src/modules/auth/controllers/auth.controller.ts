import { Body, Controller, Get, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { AppConfigService } from '../../../common/config/config.service';
import { SuccessCode } from '../../../common/constants/success-codes';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { AuthResponse } from '../../../common/interfaces/auth.interface';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { UserEntity } from '../../../database/entities/user.entity';
import { setAuthCookies } from '../auth-cookies.util';
import { DeleteAccountDto } from '../dto/delete-account.dto';
import { GoogleAuthDto } from '../dto/google-auth.dto';
import { LoginDto } from '../dto/login.dto';
import { RegisterDto } from '../dto/register.dto';
import { ResendOtpDto } from '../dto/resend-otp.dto';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { AuthService } from '../services/auth.service';

@ApiTags('Authentication')
@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: AppConfigService,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('register')
  @ApiOperation({ summary: 'Register a new user with Email & Password' })
  @ApiResponse({ status: 201, description: 'Registration initiated. OTP sent to email.' })
  async register(@Body() dto: RegisterDto): Promise<OperationResult<AuthResponse>> {
    const result = await this.authService.register(dto);
    // An existing Google account gets an account-linking code instead of a new account.
    const linking = result.user.providers.includes('google');
    return operationResult(
      result,
      linking ? SuccessCode.AUTH_OTP_SENT : SuccessCode.AUTH_REGISTERED,
    );
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with Email & Password' })
  @ApiResponse({ status: 200, description: 'Login successful or OTP required.' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OperationResult<AuthResponse>> {
    const result = await this.authService.login(dto);
    setAuthCookies(res, this.configService, result.tokens);
    // Unverified email: no session yet, a verification code was sent.
    return operationResult(
      result,
      result.requiresOtp ? SuccessCode.AUTH_OTP_SENT : SuccessCode.AUTH_LOGIN,
    );
  }

  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate / Sign up with Google OAuth ID Token' })
  @ApiResponse({ status: 200, description: 'Google authentication successful.' })
  async googleAuth(
    @Body() dto: GoogleAuthDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OperationResult<AuthResponse>> {
    const result = await this.authService.googleAuth(dto);
    setAuthCookies(res, this.configService, result.tokens);
    return operationResult(result, SuccessCode.AUTH_LOGIN);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email ownership with 6-digit OTP code' })
  @ApiResponse({ status: 200, description: 'Email verified successfully. Returns JWT tokens.' })
  async verifyEmail(
    @Body() dto: VerifyOtpDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OperationResult<AuthResponse>> {
    const result = await this.authService.verifyEmail(dto);
    setAuthCookies(res, this.configService, result.tokens);
    return operationResult(result, SuccessCode.AUTH_EMAIL_VERIFIED);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend OTP verification code' })
  @ApiResponse({ status: 200, description: 'New OTP code sent.' })
  async resendOtp(@Body() dto: ResendOtpDto): Promise<OperationResult<null>> {
    await this.authService.resendOtp(dto);
    return operationResult(null, SuccessCode.AUTH_OTP_SENT);
  }

  @Get('me')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get details of authenticated user and profile state' })
  @ApiResponse({ status: 200, description: 'User account details.' })
  async getMe(@CurrentUser() user: UserEntity): Promise<AuthResponse> {
    return this.authService.getMe(user);
  }

  @Post('delete-account')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Delete the authenticated user and all their data, permanently' })
  @ApiResponse({ status: 200, description: 'Account deleted.' })
  async deleteAccount(
    @CurrentUser() user: UserEntity,
    @Body() dto: DeleteAccountDto,
  ): Promise<OperationResult<null>> {
    await this.authService.deleteAccount(user, dto);
    return operationResult(null, SuccessCode.AUTH_ACCOUNT_DELETED);
  }
}
