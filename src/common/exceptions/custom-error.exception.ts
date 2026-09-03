import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorDefinition } from '../constants/response-codes';

export class CustomErrorException extends HttpException {
  public readonly errorDef: ErrorDefinition;
  public readonly details: unknown;

  constructor(errorDef: ErrorDefinition, details: unknown = null, overrideStatus?: number) {
    const status = overrideStatus || errorDef.status || HttpStatus.BAD_REQUEST;
    super(
      {
        code: errorDef.code,
        messageKey: errorDef.messageKey,
        message: errorDef.defaultMessage,
        severity: errorDef.severity || 'ERROR',
        notificationStyle: errorDef.notificationStyle || 'error',
        details,
      },
      status,
    );
    this.errorDef = errorDef;
    this.details = details;
  }
}
