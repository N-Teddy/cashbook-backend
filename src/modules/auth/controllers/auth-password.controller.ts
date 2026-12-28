import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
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
import { ChangePasswordDto } from '../dto/change-password.dto';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';
import { LinkAccountDto } from '../dto/link-account.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { VerifyResetCodeDto } from '../dto/verify-reset-code.dto';
import { PasswordService } from '../services/password.service';

@ApiTags('Auth Passwords & Linking')
@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthPasswordController {
  constructor(
    private readonly configService: AppConfigService,
    private readonly passwordService: PasswordService,
  ) {}

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Change password for authenticated user' })
  @ApiResponse({ status: 200, description: 'Password changed successfully.' })
  async changePassword(
    @CurrentUser() user: UserEntity,
    @Body() dto: ChangePasswordDto,
  ): Promise<OperationResult<null>> {
    await this.passwordService.changePassword(user, dto);
    return operationResult(null, SuccessCode.AUTH_PASSWORD_UPDATED);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset OTP code' })
  @ApiResponse({ status: 200, description: 'Password reset OTP dispatched.' })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<OperationResult<null>> {
    await this.passwordService.forgotPassword(dto);
    return operationResult(null, SuccessCode.AUTH_PASSWORD_RESET_REQUESTED);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('verify-reset-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify password reset OTP code and receive a reset token' })
  @ApiResponse({
    status: 200,
    description: 'Reset code verified successfully. Reset token issued.',
  })
  async verifyResetCode(
    @Body() dto: VerifyResetCodeDto,
  ): Promise<OperationResult<{ resetToken: string }>> {
    return operationResult(
      await this.passwordService.verifyResetCode(dto),
      SuccessCode.AUTH_RESET_CODE_VERIFIED,
    );
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with OTP code' })
  @ApiResponse({ status: 200, description: 'Password reset successfully.' })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<OperationResult<null>> {
    await this.passwordService.resetPassword(dto);
    return operationResult(null, SuccessCode.AUTH_PASSWORD_RESET);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('link-account')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Link email/password credentials to existing Google account via OTP' })
  @ApiResponse({ status: 200, description: 'Account linked successfully.' })
  async linkAccount(
    @Body() dto: LinkAccountDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OperationResult<AuthResponse>> {
    const result = await this.passwordService.linkAccount(dto);
    setAuthCookies(res, this.configService, result.tokens);
    return operationResult(result, SuccessCode.AUTH_ACCOUNT_LINKED);
  }
}
