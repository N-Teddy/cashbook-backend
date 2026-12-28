import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { ErrorCode } from '../constants/error-codes';
import { AppException } from '../exceptions/app.exception';
import { I18nService, TranslationParams } from '../i18n/i18n.service';
import { ApiErrorResponse } from '../interfaces/response.interface';

/** Provided in AppModule: tells the team about a 5xx. A token, so this file stays loadable by Jest. */
export const SERVER_ERROR_ALERT = 'SERVER_ERROR_ALERT';
const ALERT_EVERY_MS = 60 * 60_000;

export interface AppError {
  status: number;
  errorCode: ErrorCode;
  params?: TranslationParams;
  details?: Record<string, unknown>;
}

/** Codes for errors Nest or a library threw without one of ours. */
const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCode.PAYLOAD_TOO_LARGE,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.TOO_MANY_REQUESTS,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.SERVICE_UNAVAILABLE,
};

/** Postgres rejects input the DTOs let through (bad uuid, too long, out of range, bad date). */
// 23502: a null reached a NOT NULL column; client input, not a server fault.
const PG_BAD_INPUT = new Set(['22P02', '22001', '22003', '22007', '22008', '23502']);
const PG_UNIQUE_VIOLATION = '23505';

export function toAppError(exception: unknown): AppError {
  if (exception instanceof AppException) {
    const { errorCode, params, details } = exception;
    return { status: exception.getStatus(), errorCode, params, details };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    const message =
      typeof body === 'object' && body !== null
        ? (body as { message?: unknown }).message
        : undefined;
    // ValidationPipe: the field errors stay in details, the headline is translated.
    if (status === HttpStatus.BAD_REQUEST && Array.isArray(message)) {
      return { status, errorCode: ErrorCode.VALIDATION_FAILED, details: { fields: message } };
    }
    const fallback = status < 500 ? ErrorCode.BAD_REQUEST : ErrorCode.INTERNAL_SERVER_ERROR;
    return { status, errorCode: CODE_BY_STATUS[status] ?? fallback };
  }
  if (exception instanceof QueryFailedError) {
    const code = String((exception.driverError as { code?: string })?.code ?? '');
    if (PG_BAD_INPUT.has(code)) return { status: 400, errorCode: ErrorCode.BAD_REQUEST };
    if (code === PG_UNIQUE_VIOLATION) return { status: 409, errorCode: ErrorCode.CONFLICT };
  }
  return { status: 500, errorCode: ErrorCode.INTERNAL_SERVER_ERROR };
}

@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  // NODE_ENV read directly: AppConfigService pulls ESM-only @nestjs/config, which Jest cannot load.
  private readonly isProduction = process.env.NODE_ENV === 'production';

  /** When each failing route last raised an alert: one an hour per route, not one per request. */
  private readonly alerted = new Map<string, number>();

  constructor(
    private readonly i18n: I18nService,
    @Optional()
    @Inject(SERVER_ERROR_ALERT)
    private readonly alert?: (subject: string, text: string) => unknown,
  ) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const { status, errorCode, params, details } = toAppError(exception);
    const stack = exception instanceof Error ? exception.stack : undefined;
    // Code, route and stack only: messages can hold personal data.
    const where = `${errorCode} ${request.method} ${request.path} ${status}`;

    let body = details;
    if (status >= 500) {
      this.logger.error(where, stack);
      // The route pattern, not the path: ids would make every failure look new.
      const route = `${request.method} ${request.route?.path ?? request.path}`;
      if (this.alert && Date.now() - (this.alerted.get(route) ?? 0) > ALERT_EVERY_MS) {
        this.alerted.set(route, Date.now());
        void this.alert(`API ${errorCode} ${route}`, stack ?? 'No stack.');
      }
      if (!this.isProduction && exception instanceof Error) {
        body = { ...details, debug: exception.message };
      }
    } else {
      this.logger.warn(where);
    }

    const payload: ApiErrorResponse = {
      success: false,
      statusCode: status,
      errorCode,
      message: this.i18n.t(errorCode, this.i18n.langOf(request), params),
      ...(body ? { details: body } : {}),
      path: request.path,
      timestamp: new Date().toISOString(),
    };

    if (status === HttpStatus.TOO_MANY_REQUESTS) response.setHeader('Retry-After', '60');
    response.status(status).json(payload);
  }
}
