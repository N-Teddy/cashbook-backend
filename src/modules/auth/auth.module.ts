import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigService } from '../../common/config/config.service';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { EmailOtpEntity } from '../../database/entities/email-otp.entity';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { UploadModule } from '../upload/upload.module';
import { AuthController } from './controllers/auth.controller';
import { AuthPasswordController } from './controllers/auth-password.controller';
import { AuthSessionsController } from './controllers/auth-sessions.controller';
import { GUESS_LIMITS } from './guess-limit';
import { AuthService } from './services/auth.service';
import { AuthTokensService } from './services/auth-tokens.service';
import { GoogleAuthService } from './services/google-auth.service';
import { OtpService } from './services/otp.service';
import { PasswordService } from './services/password.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity, RefreshTokenEntity, EmailOtpEntity]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (configService: AppConfigService) => ({
        secret: configService.jwtSecret,
        signOptions: {
          expiresIn: configService.jwtExpiration as unknown as number,
          algorithm: 'HS256',
        },
      }),
    }),
    NotificationsModule,
    UploadModule,
    ThrottlerModule.forRoot(GUESS_LIMITS),
  ],
  controllers: [AuthController, AuthSessionsController, AuthPasswordController],
  providers: [
    AuthService,
    AuthTokensService,
    PasswordService,
    GoogleAuthService,
    OtpService,
    JwtStrategy,
  ],
  exports: [
    AuthService,
    AuthTokensService,
    PasswordService,
    OtpService,
    JwtStrategy,
    PassportModule,
    JwtModule,
  ],
})
export class AuthModule {}
