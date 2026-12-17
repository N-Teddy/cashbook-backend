import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import { SuccessCode } from '../../../common/constants/success-codes';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { UnauthorizedAppException } from '../../../common/exceptions/app.exception';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { AuthTokens } from '../../../common/interfaces/auth.interface';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { UserEntity } from '../../../database/entities/user.entity';
import { clearAuthCookies, setAuthCookies } from '../auth-cookies.util';
import { RefreshTokenDto } from '../dto/refresh-token.dto';
import { AuthTokensService } from '../services/auth-tokens.service';

@ApiTags('Auth Sessions')
@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthSessionsController {
  constructor(
    private readonly configService: AppConfigService,
    private readonly authTokensService: AuthTokensService,
  ) {}

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token using refresh token cookie or body' })
  @ApiResponse({ status: 200, description: 'New JWT access & refresh tokens issued.' })
  async refreshToken(
    @Req() req: Request,
    @Body() dto: RefreshTokenDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OperationResult<AuthTokens>> {
    const refreshTokenValue = dto.refreshToken || req?.cookies?.refresh_token;
    if (!refreshTokenValue) {
      throw new UnauthorizedAppException(ErrorCode.AUTH_REFRESH_TOKEN_MISSING);
    }
    const tokens = await this.authTokensService.refreshToken({ refreshToken: refreshTokenValue });
    setAuthCookies(res, this.configService, tokens);
    return operationResult(tokens, SuccessCode.AUTH_TOKEN_REFRESHED);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Logout and revoke active refresh session' })
  @ApiResponse({ status: 200, description: 'Session revoked successfully.' })
  async logout(
    @CurrentUser() user: UserEntity,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OperationResult<null>> {
    clearAuthCookies(res, this.configService);
    await this.authTokensService.logout(user.id, user.sessionId);
    return operationResult(null, SuccessCode.AUTH_LOGOUT);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Logout from all active devices and revoke all sessions' })
  @ApiResponse({ status: 200, description: 'All sessions revoked.' })
  async logoutAll(
    @CurrentUser() user: UserEntity,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OperationResult<null>> {
    clearAuthCookies(res, this.configService);
    await this.authTokensService.logoutAll(user.id);
    return operationResult(null, SuccessCode.AUTH_LOGOUT_ALL);
  }
}
