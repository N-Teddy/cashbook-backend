import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, OmitType } from '@nestjs/swagger';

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
    return this.configService.get<string>('DB_PASSWORD', 'postgres');
  }

  get dbName(): string {
    return this.configService.get<string>('DB_DATABASE', 'cashbook_db');
  }

  get dbSynchronize(): boolean {
    return this.configService.get<boolean>('DB_SYNCHRONIZE', true);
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
    return this.configService.get<string>('SWAGGER_PASSWORD', 'admin');
  }

  getDocumentBuilder() {
    return new DocumentBuilder()
      .setTitle('Cashbook REST API')
      .setDescription('Backend server API for Cashbook multi-tenant cloud sync, auth, and profile management.')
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
