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
        const lokiUrl = configService.get<string>('LOKI_URL');

        // Build the list of transports
        const targets: Array<{
          target: string;
          options: Record<string, unknown>;
          level?: string;
        }> = [];

        // Pretty console output in development
        if (isDev) {
          targets.push({
            target: 'pino-pretty',
            options: {
              colorize: true,
              singleLine: true,
              translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
              ignore: 'pid,hostname',
            },
          });
        }

        // Loki transport — ships structured logs to Grafana Loki
        if (lokiUrl) {
          targets.push({
            target: 'pino-loki',
            options: {
              host: lokiUrl,
              batching: true,
              interval: 5, // flush every 5 seconds
              labels: {
                app: 'cashbook-backend',
                environment: configService.get<string>(
                  'NODE_ENV',
                  'development',
                ),
              },
            },
          });
        }

        // Determine the transport config
        const transport =
          targets.length > 1
            ? { targets } // multi-transport (dev + loki)
            : targets.length === 1
              ? { target: targets[0].target, options: targets[0].options } // single transport
              : undefined; // no transport — raw JSON to stdout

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
              environment: configService.get<string>(
                'NODE_ENV',
                'development',
              ),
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
            transport,
          },
        };
      },
    }),
  ],
  exports: [PinoLoggerModule],
})
export class AppLoggerModule { }
