import { Injectable, Logger } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import { UnauthorizedAppException } from '../../../common/exceptions/app.exception';

export interface GooglePayload {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

@Injectable()
export class GoogleAuthService {
  private readonly logger = new Logger(GoogleAuthService.name);
  private client: OAuth2Client;

  constructor(private readonly configService: AppConfigService) {
    this.client = new OAuth2Client();
  }

  async verifyIdToken(idToken: string): Promise<GooglePayload> {
    try {
      const allowedClientIds = this.configService.googleAllowedClientIds;
      if (allowedClientIds.length === 0) {
        throw new UnauthorizedAppException(ErrorCode.AUTH_GOOGLE_NOT_CONFIGURED);
      }
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: allowedClientIds,
      });

      const payload = ticket.getPayload();
      if (!payload?.email) {
        throw new UnauthorizedAppException(ErrorCode.AUTH_GOOGLE_TOKEN_INVALID);
      }

      return {
        sub: payload.sub,
        email: payload.email.toLowerCase().trim(),
        emailVerified: payload.email_verified === true,
        name: payload.name,
        picture: payload.picture,
      };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Google token verification failed: ${msg}`);
      throw new UnauthorizedAppException(ErrorCode.AUTH_GOOGLE_TOKEN_INVALID);
    }
  }
}
