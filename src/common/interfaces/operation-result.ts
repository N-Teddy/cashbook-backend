import { SuccessCode } from '../constants/success-codes';
import { PaginationMeta } from './response.interface';

/** What a mutation returns so the response carries a translated success message. */
export interface OperationResult<T> {
  data: T;
  successCode: SuccessCode;
  meta?: PaginationMeta;
}

export function operationResult<T>(
  data: T,
  successCode: SuccessCode,
  meta?: PaginationMeta,
): OperationResult<T> {
  return { data, successCode, meta };
}

const SUCCESS_CODES = new Set<string>(Object.values(SuccessCode));

/** A valid successCode is the discriminator: `data` alone also appears in domain objects. */
export function isOperationResult(value: unknown): value is OperationResult<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'data' in value &&
    SUCCESS_CODES.has((value as { successCode?: string }).successCode ?? '')
  );
}
