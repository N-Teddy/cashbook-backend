import { Module } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const isDev = configService.get<string>('NODE_ENV') !== 'production';

        return {
          pinoHttp: {
            level: isDev ? 'debug' : 'info',
            autoLogging: true,
            genReqId: (req) =>
              (req.headers['x-request-id'] as string) ||
              (req.headers['x-correlation-id'] as string) ||
              crypto.randomUUID(),
            customProps: (req) => ({
              service: 'cashbook-backend',
              environment: configService.get<string>('NODE_ENV', 'development'),
              reqId:
                (req.headers['x-request-id'] as string) ||
                (req.headers['x-correlation-id'] as string),
            }),
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'body.password',
                'body.token',
                'body.refreshToken',
                'body.secret',
              ],
              censor: '[REDACTED]',
            },
            transport: isDev
              ? {
                  target: 'pino-pretty',
                  options: {
                    colorize: true,
                    singleLine: true,
                    translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
                    ignore: 'pid,hostname',
                  },
                }
              : undefined,
          },
        };
      },
    }),
  ],
  exports: [PinoLoggerModule],
})
export class AppLoggerModule {}
