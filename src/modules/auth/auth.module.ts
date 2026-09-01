import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { UserEntity } from '../../database/entities/user.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { EmailOtpEntity } from '../../database/entities/email-otp.entity';

import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { OtpService } from './otp.service';
import { AuthController } from './auth.controller';

import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { AppConfigService } from '../../common/config/config.service';

import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      ProfileEntity,
      RefreshTokenEntity,
      EmailOtpEntity,
    ]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (configService: AppConfigService) => ({
        secret: configService.jwtSecret,
        signOptions: {
          expiresIn: configService.jwtExpiration as any,
          algorithm: 'HS256',
        },
      }),
    }),
    NotificationsModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    GoogleAuthService,
    OtpService,
    JwtStrategy,
  ],

  exports: [AuthService, JwtStrategy, PassportModule, JwtModule],
})
export class AuthModule {}
