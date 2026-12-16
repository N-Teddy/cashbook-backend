import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { ErrorDefinition, RESPONSE_CODES } from '../constants/response-codes';
import { CustomErrorException } from '../exceptions/custom-error.exception';
import { ErrorResponse } from '../interfaces/response.interface';

const BAD_INPUT_PG_CODES: Record<string, string> = {
  '22P02': 'Invalid identifier or value format.',
  '22001': 'A text value is longer than allowed.',
  '22003': 'A numeric value is out of range.',
  '22007': 'Invalid date value.',
  '22008': 'Date value out of range.',
};
const pgCode = (e: QueryFailedError) => String((e.driverError as { code?: string })?.code ?? '');

interface ExceptionResponseBody {
  code?: number | string;
  message?: string | string[];
  details?: unknown;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorDef: ErrorDefinition = RESPONSE_CODES.UNKNOWN_EXCEPTION;
    let details: unknown = null;
    let hint: string | undefined;
    let retryAfter: number | undefined;

    if (exception instanceof Error && exception.message?.includes('Too Many Requests')) {
      status = HttpStatus.TOO_MANY_REQUESTS;
      errorDef = RESPONSE_CODES.TOO_MANY_REQUESTS;
      hint = 'You are sending requests too quickly. Please wait a moment before trying again.';
      retryAfter = 60;
    } else if (exception instanceof CustomErrorException) {
      status = exception.getStatus();
      errorDef = exception.errorDef || RESPONSE_CODES.UNKNOWN_EXCEPTION;
      details = exception.details || null;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (this.isExceptionResponseBody(exceptionResponse)) {
        const res = exceptionResponse;
        const mappedCode = res.code || this.mapHttpStatusToCode(status).code;
        const mappedDef = this.resolveCode(
          typeof mappedCode === 'number' ? mappedCode : parseInt(mappedCode, 10),
        );
        errorDef = mappedDef;

        if (Array.isArray(res.message)) {
          details = res.message;
          errorDef = {
            ...mappedDef,
            defaultMessage: res.message[0] || mappedDef.defaultMessage,
            messageKey: `error.http_${status}`,
          };
        } else if (res.details) {
          details = res.details;
        } else if (
          typeof res.message === 'string' &&
          mappedDef.code === this.mapHttpStatusToCode(status).code
        ) {
          errorDef = {
            ...mappedDef,
            defaultMessage:
              status === HttpStatus.TOO_MANY_REQUESTS
                ? RESPONSE_CODES.TOO_MANY_REQUESTS.defaultMessage
                : res.message,
            messageKey: `error.http_${status}`,
          };
        }
      } else {
        const mappedCode = this.mapHttpStatusToCode(status);
        errorDef = {
          ...mappedCode,
          defaultMessage:
            status === HttpStatus.TOO_MANY_REQUESTS
              ? RESPONSE_CODES.TOO_MANY_REQUESTS.defaultMessage
              : exception.message,
          messageKey: `error.http_${status}`,
        };
      }
    } else if (exception instanceof QueryFailedError && BAD_INPUT_PG_CODES[pgCode(exception)]) {
      // Input the DTOs let through but Postgres rejects (bad uuid, too long, out of range) is a 400.
      status = HttpStatus.BAD_REQUEST;
      errorDef = {
        ...RESPONSE_CODES.BAD_REQUEST,
        defaultMessage: BAD_INPUT_PG_CODES[pgCode(exception)],
        messageKey: 'error.http_400',
      };
    } else if (exception instanceof Error) {
      const isProduction = process.env.NODE_ENV === 'production';
      errorDef = {
        ...RESPONSE_CODES.UNKNOWN_EXCEPTION,
        defaultMessage: isProduction
          ? RESPONSE_CODES.UNKNOWN_EXCEPTION.defaultMessage
          : exception.message || RESPONSE_CODES.UNKNOWN_EXCEPTION.defaultMessage,
      };
    }

    const payload: ErrorResponse = {
      success: false,
      error: {
        code: errorDef.code,
        message: errorDef.defaultMessage,
        messageKey: errorDef.messageKey,
        severity: errorDef.severity || 'ERROR',
        notificationStyle: errorDef.notificationStyle || 'error',
        details,
        hint,
        retryAfter,
        timestamp: new Date().toISOString(),
        path: request.url,
      },
    };

    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      response.setHeader('Retry-After', String(retryAfter ?? 60));
    }

    this.logger.error(
      `${request.method} ${request.path} ${status} - ${errorDef.defaultMessage}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    response.status(status).json(payload);
  }

  private isExceptionResponseBody(response: unknown): response is ExceptionResponseBody {
    return (
      typeof response === 'object' &&
      response !== null &&
      ('code' in response || 'message' in response || 'details' in response)
    );
  }

  private mapHttpStatusToCode(status: number): ErrorDefinition {
    const map: Record<number, ErrorDefinition> = {
      [HttpStatus.BAD_REQUEST]: RESPONSE_CODES.BAD_REQUEST,
      [HttpStatus.UNAUTHORIZED]: RESPONSE_CODES.UNAUTHORIZED,
      [HttpStatus.FORBIDDEN]: RESPONSE_CODES.FORBIDDEN_ACCESS,
      [HttpStatus.NOT_FOUND]: RESPONSE_CODES.NOT_FOUND,
      [HttpStatus.CONFLICT]: RESPONSE_CODES.CONFLICT,
      [HttpStatus.TOO_MANY_REQUESTS]: RESPONSE_CODES.TOO_MANY_REQUESTS,
      [HttpStatus.INTERNAL_SERVER_ERROR]: RESPONSE_CODES.INTERNAL_SERVER_ERROR,
    };
    return map[status] || RESPONSE_CODES.UNKNOWN_EXCEPTION;
  }

  private resolveCode(code: number | string): ErrorDefinition {
    const numericCode = typeof code === 'string' ? parseInt(code, 10) : code;
    const entry = Object.values(RESPONSE_CODES).find((e) => e.code === numericCode);
    return entry || RESPONSE_CODES.UNKNOWN_EXCEPTION;
  }
}
