import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigService } from '../../common/config/config.service';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { EmailOtpEntity } from '../../database/entities/email-otp.entity';
import { ProfileEntity } from '../../database/entities/profile.entity';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { UserEntity } from '../../database/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { OtpService } from './otp.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity, ProfileEntity, RefreshTokenEntity, EmailOtpEntity]),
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
  ],
  controllers: [AuthController],
  providers: [AuthService, GoogleAuthService, OtpService, JwtStrategy],

  exports: [AuthService, OtpService, JwtStrategy, PassportModule, JwtModule],
})
export class AuthModule {}
