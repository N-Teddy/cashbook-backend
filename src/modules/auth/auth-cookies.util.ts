import type { Response } from 'express';
import { AppConfigService } from '../../common/config/config.service';
import { AuthTokens } from '../../common/interfaces/auth.interface';

/** HttpOnly auth cookies; the refresh cookie is only sent to the auth routes. */
export function setAuthCookies(res: Response, config: AppConfigService, tokens?: AuthTokens) {
  if (!tokens) return;
  const cookiePath = `/${config.globalPrefix}/auth`;
  res.cookie('access_token', tokens.accessToken, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('refresh_token', tokens.refreshToken, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: cookiePath,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response, config: AppConfigService) {
  const cookiePath = `/${config.globalPrefix}/auth`;
  res.clearCookie('access_token');
  res.clearCookie('refresh_token', { path: cookiePath });
}
