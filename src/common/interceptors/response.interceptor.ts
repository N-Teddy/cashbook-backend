import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { SILENT_SUCCESS_CODES } from '../constants/success-codes';
import { I18nService, Lang, langStorage } from '../i18n/i18n.service';
import { isOperationResult } from '../interfaces/operation-result';
import { ApiResponse, PaginationMeta } from '../interfaces/response.interface';

interface Page {
  data: unknown[];
  meta: PaginationMeta;
  extra: Record<string, unknown>;
}

/** Normalises the two list shapes services return: {items, meta} and {data, total, page, limit}. */
export function toPage(value: unknown): Page | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;

  if (Array.isArray(v.items) && typeof v.meta === 'object' && v.meta !== null) {
    const { items, meta, ...extra } = v;
    return { data: items as unknown[], meta: meta as PaginationMeta, extra };
  }

  if (Array.isArray(v.data) && typeof v.total === 'number' && 'page' in v && 'limit' in v) {
    // Companion fields (e.g. a statement's `account` header) stay next to data/meta.
    const { data, total, page, limit, totalPages, ...extra } = v;
    const itemsPerPage = Math.max(1, Number(limit) || 20);
    return {
      data: data as unknown[],
      meta: {
        itemCount: (data as unknown[]).length,
        totalItems: total,
        itemsPerPage,
        totalPages: typeof totalPages === 'number' ? totalPages : Math.ceil(total / itemsPerPage),
        currentPage: Math.max(1, Number(page) || 1),
      },
      extra,
    };
  }
  return undefined;
}

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly i18n: I18nService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const lang = this.i18n.langOf(request);

    // The handler runs on subscribe, so it runs inside the language context (used by emails).
    const handled = new Observable<unknown>((subscriber) =>
      langStorage.run(lang, () => next.handle().subscribe(subscriber)),
    );

    return handled.pipe(
      // Streams/downloads that own the raw response must not be wrapped.
      map((value) =>
        response.headersSent ? value : this.wrap(value, request.method, response.statusCode, lang),
      ),
    );
  }

  private wrap(
    value: unknown,
    method: string,
    statusCode: number,
    lang: Lang,
  ): ApiResponse<unknown> {
    const timestamp = new Date().toISOString();

    if (isOperationResult(value)) {
      const { data, successCode, meta } = value;
      return {
        success: true,
        statusCode,
        successCode,
        message: this.i18n.t(successCode, lang),
        silent: method === 'GET' || SILENT_SUCCESS_CODES.has(successCode),
        data,
        ...(meta ? { meta } : {}),
        timestamp,
      };
    }

    const page = toPage(value);
    if (page) {
      return {
        ...page.extra,
        success: true,
        statusCode,
        silent: true,
        data: page.data,
        meta: page.meta,
        timestamp,
      };
    }

    return { success: true, statusCode, silent: true, data: value, timestamp };
  }
}
