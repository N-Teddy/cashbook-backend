import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { RESPONSE_CODES, ResponseCodeKey, SuccessDefinition } from '../constants/response-codes';
import { PaginatedResponse, StandardResponse } from '../interfaces/response.interface';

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

interface LegacyPaginatedPayload<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages?: number;
}

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, StandardResponse<T> | PaginatedResponse<unknown>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<StandardResponse<T> | PaginatedResponse<unknown>> {
    return next.handle().pipe(
      map((res) => {
        const request = context.switchToHttp().getRequest<{ method?: string }>();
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
            silent: explicit.silent ?? (successDef as { silent?: boolean }).silent ?? isGet,
            data: explicit.data,
          };
        }

        if (this.isPaginatedResponsePayload(res)) {
          const { items, meta, ...extra } = res as PaginatedResponsePayload<T>;
          return {
            ...extra,
            success: true,
            code: defaultDef.code,
            messageKey: defaultDef.messageKey,
            message: defaultDef.defaultMessage,
            notificationStyle: defaultDef.notificationStyle || 'success',
            silent: isGet,
            data: items,
            meta,
          };
        }

        if (this.isLegacyPaginatedPayload(res)) {
          const legacy = res as LegacyPaginatedPayload<unknown>;
          // Keep companion fields (e.g. a statement's `account` header) next to data/meta.
          const { data: _d, total: _t, page: _p, limit: _l, totalPages: _tp, ...extra } = legacy;
          const safeLimit = Math.max(1, legacy.limit || 20);
          const totalPages =
            legacy.totalPages ?? (safeLimit > 0 ? Math.ceil(legacy.total / safeLimit) : 1);

          return {
            ...extra,
            success: true,
            code: defaultDef.code,
            messageKey: defaultDef.messageKey,
            message: defaultDef.defaultMessage,
            notificationStyle: defaultDef.notificationStyle || 'success',
            silent: isGet,
            data: legacy.data,
            meta: {
              itemCount: legacy.data.length,
              totalItems: legacy.total,
              itemsPerPage: safeLimit,
              totalPages,
              currentPage: Math.max(1, legacy.page || 1),
            },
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

  private isSuccessResponsePayload(res: unknown): res is SuccessResponsePayload<unknown> {
    return (
      typeof res === 'object' &&
      res !== null &&
      'data' in res &&
      ('successCode' in res || 'silent' in res)
    );
  }

  private isPaginatedResponsePayload(res: unknown): res is PaginatedResponsePayload<unknown> {
    return typeof res === 'object' && res !== null && 'items' in res && 'meta' in res;
  }

  private isLegacyPaginatedPayload(res: unknown): res is LegacyPaginatedPayload<unknown> {
    return (
      typeof res === 'object' &&
      res !== null &&
      'data' in res &&
      Array.isArray((res as Record<string, unknown>).data) &&
      'total' in res &&
      typeof (res as Record<string, unknown>).total === 'number' &&
      'page' in res &&
      'limit' in res
    );
  }
}
