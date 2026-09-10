import * as dns from 'node:dns';

dns.setDefaultResultOrder('ipv4first');

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module';
import { AppConfigService } from './common/config/config.service';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // Cookie Parser Middleware
  app.use(cookieParser());

  // Use Pino Logger for Loki Alloy integration

  app.useLogger(app.get(Logger));

  // Global Exception Filter
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Global Response Interceptor
  app.useGlobalInterceptors(new ResponseInterceptor());

  const configService = app.get(AppConfigService);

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
      'X-Request-ID',
      'ngrok-skip-browser-warning',
    ],
    credentials: true,
  });

  app.enableShutdownHooks();

  const port = configService.port;
  await app.listen(port);

  const logger = app.get(Logger);
  logger.log(
    `Cashbook Backend operational at: http://localhost:${port}/${configService.globalPrefix}`,
  );
  logger.log(`Scalar API Reference available at: http://localhost:${port}/docs`);
  logger.log(
    `Swagger Documentation available at: http://localhost:${port}/${configService.swaggerPrefix}`,
  );
}

bootstrap();
