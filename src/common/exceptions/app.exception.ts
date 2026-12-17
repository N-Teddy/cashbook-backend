import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../constants/error-codes';
import { TranslationParams } from '../i18n/i18n.service';

export interface AppExceptionOptions {
  status?: HttpStatus;
  /** Values for {{placeholders}} in the translated message. */
  params?: TranslationParams;
  /** Extra machine-readable data returned to the client as-is. */
  details?: Record<string, unknown>;
  cause?: unknown;
}

export class AppException extends HttpException {
  public readonly errorCode: ErrorCode;
  public readonly params?: TranslationParams;
  public readonly details?: Record<string, unknown>;

  constructor(errorCode: ErrorCode, options: AppExceptionOptions | HttpStatus = {}) {
    const opts = typeof options === 'number' ? { status: options } : options;
    super({ errorCode }, opts.status ?? HttpStatus.BAD_REQUEST, { cause: opts.cause });
    this.errorCode = errorCode;
    this.params = opts.params;
    this.details = opts.details;
  }
}

type ShortcutArgs = [
  errorCode: ErrorCode,
  params?: TranslationParams,
  details?: Record<string, unknown>,
];

export class BadRequestAppException extends AppException {
  constructor(...[errorCode, params, details]: ShortcutArgs) {
    super(errorCode, { status: HttpStatus.BAD_REQUEST, params, details });
  }
}

export class UnauthorizedAppException extends AppException {
  constructor(...[errorCode, params, details]: ShortcutArgs) {
    super(errorCode, { status: HttpStatus.UNAUTHORIZED, params, details });
  }
}

export class ForbiddenAppException extends AppException {
  constructor(...[errorCode, params, details]: ShortcutArgs) {
    super(errorCode, { status: HttpStatus.FORBIDDEN, params, details });
  }
}

export class NotFoundAppException extends AppException {
  constructor(...[errorCode, params, details]: ShortcutArgs) {
    super(errorCode, { status: HttpStatus.NOT_FOUND, params, details });
  }
}

export class ConflictAppException extends AppException {
  constructor(...[errorCode, params, details]: ShortcutArgs) {
    super(errorCode, { status: HttpStatus.CONFLICT, params, details });
  }
}
