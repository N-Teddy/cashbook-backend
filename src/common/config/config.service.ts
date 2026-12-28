import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder } from '@nestjs/swagger';

@Injectable()
export class AppConfigService {
  constructor(private configService: ConfigService) {}

  get nodeEnv(): string {
    return this.configService.get<string>('NODE_ENV', 'development');
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get port(): number {
    return this.configService.get<number>('PORT', 3000);
  }

  get globalPrefix(): string {
    return this.configService.get<string>('GLOBAL_PREFIX', 'api/v1');
  }

  /** How many reverse proxies stand in front of the API (0: none, read the socket address). */
  get trustProxy(): number {
    return this.configService.get<number>('TRUST_PROXY', 0);
  }

  get dbHost(): string {
    return this.configService.get<string>('DB_HOST', 'localhost');
  }

  get dbPort(): number {
    return this.configService.get<number>('DB_PORT', 5432);
  }

  get dbUsername(): string {
    return this.configService.get<string>('DB_USERNAME', 'postgres');
  }

  get dbPassword(): string {
    const password = this.configService.get<string>('DB_PASSWORD');
    if (!password) throw new Error('FATAL: DB_PASSWORD environment variable is not set.');
    return password;
  }

  get dbName(): string {
    return this.configService.get<string>('DB_DATABASE', 'cashbook_db');
  }

  get dbLogging(): boolean {
    return this.configService.get<boolean>('DB_LOGGING', false);
  }

  get swaggerPrefix(): string {
    return this.configService.get<string>('SWAGGER_PREFIX', 'docs/swagger');
  }

  get swaggerUser(): string {
    return this.configService.get<string>('SWAGGER_USER', 'admin');
  }

  get swaggerPassword(): string {
    const password = this.configService.get<string>('SWAGGER_PASSWORD');
    if (!password) throw new Error('FATAL: SWAGGER_PASSWORD environment variable is not set.');
    return password;
  }

  get jwtSecret(): string {
    const secret = this.configService.get<string>('JWT_SECRET');
    if (!secret) throw new Error('FATAL: JWT_SECRET environment variable is not set.');
    return secret;
  }

  get jwtExpiration(): string {
    return this.configService.get<string>('JWT_EXPIRATION', '15m');
  }

  get jwtRefreshSecret(): string {
    const secret = this.configService.get<string>('JWT_REFRESH_SECRET');
    if (!secret) throw new Error('FATAL: JWT_REFRESH_SECRET environment variable is not set.');
    return secret;
  }

  get jwtRefreshExpiration(): string {
    return this.configService.get<string>('JWT_REFRESH_EXPIRATION', '30d');
  }

  get googleClientId(): string {
    return this.configService.get<string>('GOOGLE_CLIENT_ID', '');
  }

  get googleClientIdWeb(): string {
    return this.configService.get<string>('GOOGLE_CLIENT_ID_WEB', '');
  }

  get googleClientIdAndroid(): string {
    return this.configService.get<string>('GOOGLE_CLIENT_ID_ANDROID', '');
  }

  get googleClientIdIos(): string {
    return this.configService.get<string>('GOOGLE_CLIENT_ID_IOS', '');
  }

  get googleClientSecret(): string {
    return this.configService.get<string>('GOOGLE_CLIENT_SECRET', '');
  }

  get googleAllowedClientIds(): string[] {
    const ids = [
      this.googleClientId,
      this.googleClientIdWeb,
      this.googleClientIdAndroid,
      this.googleClientIdIos,
    ].filter((id) => Boolean(id && id.trim().length > 0));
    return ids;
  }

  get corsOrigins(): (string | RegExp)[] {
    if (this.isProduction) {
      const origins = this.configService.get<string>('CORS_ORIGINS', '');
      return origins ? origins.split(',').map((o) => o.trim()) : [];
    }
    return [
      /^http:\/\/localhost:\d+$/,
      /^https:\/\/.*\.ngrok-free\.app$/,
      /^https:\/\/.*\.ngrok\.app$/,
    ];
  }

  get smtpHost(): string {
    return this.configService.get<string>('SMTP_HOST', 'localhost');
  }

  get smtpPort(): number {
    return Number(this.configService.get<number>('SMTP_PORT', 1025));
  }

  get smtpSecure(): boolean {
    const val = this.configService.get<string | boolean>('SMTP_SECURE', false);
    return val === true || val === 'true';
  }

  get smtpUser(): string {
    return this.configService.get<string>('SMTP_USER', '');
  }

  get smtpPass(): string {
    return this.configService.get<string>('SMTP_PASS', '');
  }

  get smtpFrom(): string {
    return this.configService.get<string>('SMTP_FROM', 'Cashbook <no-reply@cashbook.local>');
  }

  /** Where feedback goes. Development falls back to the sender, as Maildev catches everything. */
  get supportEmail(): string {
    const email = this.configService.get<string>('SUPPORT_EMAIL', '');
    return email || (this.isProduction ? '' : this.smtpFrom);
  }

  get saltRoundsPassword(): number {
    return this.configService.get<number>('SALT_ROUNDS_PASSWORD', 12);
  }

  get saltRoundsOtp(): number {
    return this.configService.get<number>('SALT_ROUNDS_OTP', 10);
  }

  get saltRoundsPin(): number {
    return this.configService.get<number>('SALT_ROUNDS_PIN', 10);
  }

  get cloudinaryCloudName(): string {
    return this.configService.get<string>('CLOUDINARY_CLOUD_NAME', '');
  }

  get cloudinaryApiKey(): string {
    return this.configService.get<string>('CLOUDINARY_API_KEY', '');
  }

  get cloudinaryApiSecret(): string {
    return this.configService.get<string>('CLOUDINARY_API_SECRET', '');
  }

  getDocumentBuilder() {
    return new DocumentBuilder()
      .setTitle('Cashbook REST API')
      .setDescription(
        'Backend server API for Cashbook multi-tenant cloud sync, auth, and profile management.',
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          name: 'JWT',
          description: 'Enter JWT Access Token',
          in: 'header',
        },
        'JWT-auth',
      )
      .addApiKey(
        {
          type: 'apiKey',
          name: 'X-Profile-ID',
          in: 'header',
          description: 'Profile UUID context header',
        },
        'Profile-Header',
      )
      .build();
  }
}
