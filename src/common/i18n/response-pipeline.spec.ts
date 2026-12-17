import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  NotFoundException,
} from '@nestjs/common';
import { request as expressRequest, type Request } from 'express';
import { lastValueFrom, Observable, of } from 'rxjs';
import { QueryFailedError } from 'typeorm';
import { ErrorCode } from '../constants/error-codes';
import { SuccessCode } from '../constants/success-codes';
import { AppException, NotFoundAppException } from '../exceptions/app.exception';
import { toAppError } from '../filters/global-exception.filter';
import { ResponseInterceptor, toPage } from '../interceptors/response.interceptor';
import { operationResult } from '../interfaces/operation-result';
import { I18nService, interpolate, langStorage } from './i18n.service';

const i18n = new I18nService();

/** A real express request object, so acceptsLanguages behaves as in production. */
function reqWith(acceptLanguage?: string, method = 'POST'): Request {
  const req = Object.create(expressRequest) as Request;
  Object.assign(req, {
    method,
    headers: acceptLanguage ? { 'accept-language': acceptLanguage } : {},
  });
  return req;
}

describe('I18nService', () => {
  it('picks the language from Accept-Language, regional tags included', () => {
    expect(i18n.langOf(reqWith('fr-FR,fr;q=0.9,en;q=0.8'))).toBe('fr');
    expect(i18n.langOf(reqWith('en-US'))).toBe('en');
    expect(i18n.langOf(reqWith('de-DE'))).toBe('en');
    expect(i18n.langOf(reqWith())).toBe('en');
  });

  it('translates codes and interpolates params', () => {
    expect(i18n.t(ErrorCode.NOT_FOUND, 'fr')).toBe("La ressource demandée n'a pas été trouvée.");
    expect(i18n.t(SuccessCode.AUTH_LOGOUT, 'en')).toBe('You have been signed out.');
    expect(interpolate('Hi {{name}} {{missing}}', { name: 'Ana' })).toBe('Hi Ana {{missing}}');
  });

  it('reads the current language from the request context', () => {
    expect(i18n.current()).toBe('en');
    expect(langStorage.run('fr', () => i18n.current())).toBe('fr');
    expect(langStorage.run('fr', () => i18n.email().otp.pin_reset.title)).toBe(
      'Réinitialisez le PIN de votre profil',
    );
  });
});

describe('toAppError', () => {
  it('keeps code, status and params of an AppException', () => {
    expect(toAppError(new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND, { id: 1 }))).toEqual({
      status: 404,
      errorCode: ErrorCode.PROFILE_NOT_FOUND,
      params: { id: 1 },
      details: undefined,
    });
    expect(toAppError(new AppException(ErrorCode.PROFILE_LOCKED, 423)).status).toBe(423);
  });

  it('maps Nest exceptions by status, and validation arrays to VALIDATION_FAILED', () => {
    expect(toAppError(new NotFoundException('x')).errorCode).toBe(ErrorCode.NOT_FOUND);
    expect(toAppError(new BadRequestException(['email must be an email']))).toEqual({
      status: 400,
      errorCode: ErrorCode.VALIDATION_FAILED,
      details: { fields: ['email must be an email'] },
    });
  });

  it('maps Postgres input errors and hides everything else as 500', () => {
    const pg = (code: string) =>
      new QueryFailedError('q', [], Object.assign(new Error(), { code }));
    expect(toAppError(pg('22P02'))).toEqual({ status: 400, errorCode: ErrorCode.BAD_REQUEST });
    expect(toAppError(pg('23505'))).toEqual({ status: 409, errorCode: ErrorCode.CONFLICT });
    expect(toAppError(new Error('boom'))).toEqual({
      status: 500,
      errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
    });
  });
});

describe('ResponseInterceptor', () => {
  const run = (value: unknown, req: Request, statusCode = 200) => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ statusCode, headersSent: false }),
      }),
    } as unknown as ExecutionContext;
    const next: CallHandler = { handle: () => of(value) };
    return lastValueFrom(new ResponseInterceptor(i18n).intercept(context, next)) as Promise<
      Record<string, unknown>
    >;
  };

  it('translates the success code of an operation result', async () => {
    const result = operationResult({ id: 1 }, SuccessCode.OPERATION_SUCCESS);
    expect(await run(result, reqWith('fr'), 201)).toMatchObject({
      success: true,
      statusCode: 201,
      successCode: SuccessCode.OPERATION_SUCCESS,
      message: 'Opération effectuée avec succès.',
      silent: false,
      data: { id: 1 },
    });
  });

  it('runs the handler inside the request language', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => reqWith('fr'),
        getResponse: () => ({ statusCode: 200, headersSent: false }),
      }),
    } as unknown as ExecutionContext;
    let seen: string | undefined;
    const next: CallHandler = {
      // Nest calls the handler on subscribe; read the context at that moment.
      handle: () =>
        new Observable((sub) => {
          seen = i18n.current();
          sub.next(null);
          sub.complete();
        }),
    };
    await lastValueFrom(new ResponseInterceptor(i18n).intercept(context, next));
    expect(seen).toBe('fr');
  });

  it('marks silent codes and plain values as silent', async () => {
    const logout = await run(operationResult(null, SuccessCode.AUTH_LOGOUT), reqWith());
    expect(logout.silent).toBe(true);
    const plain = await run({ data: 'not a code' }, reqWith(undefined, 'GET'));
    expect(plain).toMatchObject({ silent: true, data: { data: 'not a code' } });
    expect(plain).not.toHaveProperty('successCode');
  });

  it('normalises legacy pagination and keeps companion fields', () => {
    expect(toPage({ data: [1, 2], total: 5, page: 2, limit: 2, account: 'a' })).toEqual({
      data: [1, 2],
      meta: { itemCount: 2, totalItems: 5, itemsPerPage: 2, totalPages: 3, currentPage: 2 },
      extra: { account: 'a' },
    });
  });
});
