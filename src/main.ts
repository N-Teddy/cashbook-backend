import * as dns from 'node:dns';

dns.setDefaultResultOrder('ipv4first');

import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { AppConfigService } from './common/config/config.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Cookie Parser Middleware
  app.use(cookieParser());

  // Exception filter and response interceptor are registered in AppModule (they need DI).

  const configService = app.get(AppConfigService);

  // The caller's real address, for the sign-in limits.
  app.set('trust proxy', configService.trustProxy);

  // Security & Optimization Middleware
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: configService.isProduction,
    }),
  );
  app.use(compression());

  // Global Prefix
  app.setGlobalPrefix(configService.globalPrefix);

  // Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // OpenAPI & Scalar API Reference Setup (Disabled in Production)
  if (!configService.isProduction) {
    const documentConfig = configService.getDocumentBuilder();
    const document = SwaggerModule.createDocument(app, documentConfig);

    // Swagger UI
    SwaggerModule.setup(configService.swaggerPrefix, app, document, {
      swaggerOptions: {
        persistAuthorization: true,
      },
    });

    // Scalar API Reference
    app.use(
      '/docs',
      apiReference({
        spec: {
          content: document,
        },
      }),
    );
  }

  // CORS Configuration
  app.enableCors({
    origin: configService.corsOrigins,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Profile-ID',
      'X-Profile-Unlock',
      'X-Request-ID',
      'ngrok-skip-browser-warning',
    ],
    credentials: true,
  });

  app.enableShutdownHooks();

  const port = configService.port;
  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(
    `Cashbook Backend operational at: http://localhost:${port}/${configService.globalPrefix}`,
  );
  logger.log(`Scalar API Reference available at: http://localhost:${port}/docs`);
  logger.log(
    `Swagger Documentation available at: http://localhost:${port}/${configService.swaggerPrefix}`,
  );
}

bootstrap();
