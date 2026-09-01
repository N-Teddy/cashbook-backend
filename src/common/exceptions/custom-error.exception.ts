import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorDefinition, RESPONSE_CODES } from '../constants/response-codes';

export class CustomErrorException extends HttpException {
  public readonly errorDef: ErrorDefinition;
  public readonly details: any;

  constructor(errorDef: ErrorDefinition, details: any = null, overrideStatus?: number) {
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
