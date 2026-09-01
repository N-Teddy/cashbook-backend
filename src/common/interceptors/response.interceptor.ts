import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  RESPONSE_CODES,
  ResponseCodeKey,
  SuccessDefinition,
} from '../constants/response-codes';
import {
  StandardResponse,
  PaginatedResponse,
} from '../interfaces/response.interface';

interface SuccessResponsePayload<T> {
  data: T;
  successCode?: ResponseCodeKey;
  silent?: boolean;
}

interface PaginatedResponsePayload<T> {
  items: T[];
  meta: {
    itemCount: number;
    totalItems: number;
    itemsPerPage: number;
    totalPages: number;
    currentPage: number;
  };
}

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, StandardResponse<T> | PaginatedResponse<any>>
{
  constructor(private reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<StandardResponse<T> | PaginatedResponse<any>> {
    return next.handle().pipe(
      map((res) => {
        const request = context.switchToHttp().getRequest<any>();
        const httpMethod = request?.method;
        const isGet = httpMethod === 'GET';

        const defaultDef: SuccessDefinition = RESPONSE_CODES.SUCCESS;

        if (this.isSuccessResponsePayload(res)) {
          const explicit = res as SuccessResponsePayload<T>;
          const successKey = explicit.successCode;
          const successDef = successKey ? RESPONSE_CODES[successKey] : defaultDef;

          return {
            success: true,
            code: successDef.code,
            messageKey: successDef.messageKey,
            message: successDef.defaultMessage,
            notificationStyle: successDef.notificationStyle || 'success',
            silent: explicit.silent ?? (successDef as any).silent ?? isGet,
            data: explicit.data,
          };
        }

        if (this.isPaginatedResponsePayload(res)) {
          const paginated = res as PaginatedResponsePayload<T>;
          return {
            success: true,
            code: defaultDef.code,
            messageKey: defaultDef.messageKey,
            message: defaultDef.defaultMessage,
            notificationStyle: defaultDef.notificationStyle || 'success',
            silent: isGet,
            data: paginated.items,
            meta: paginated.meta,
          };
        }

        return {
          success: true,
          code: defaultDef.code,
          messageKey: defaultDef.messageKey,
          message: defaultDef.defaultMessage,
          notificationStyle: defaultDef.notificationStyle || 'success',
          silent: isGet,
          data: res,
        };
      }),
    );
  }

  private isSuccessResponsePayload(
    res: unknown,
  ): res is SuccessResponsePayload<unknown> {
    return (
      typeof res === 'object' &&
      res !== null &&
      'data' in res &&
      ('successCode' in res || 'silent' in res)
    );
  }

  private isPaginatedResponsePayload(
    res: unknown,
  ): res is PaginatedResponsePayload<unknown> {
    return (
      typeof res === 'object' && res !== null && 'items' in res && 'meta' in res
    );
  }
}
