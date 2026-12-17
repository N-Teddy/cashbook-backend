import { ErrorCode } from '../constants/error-codes';
import { SuccessCode } from '../constants/success-codes';

export interface PaginationMeta {
  itemCount: number;
  totalItems: number;
  itemsPerPage: number;
  totalPages: number;
  currentPage: number;
}

export interface ApiResponse<T> {
  success: true;
  statusCode: number;
  /** Present on mutations; `message` is its translation in the request's language. */
  successCode?: SuccessCode;
  message?: string;
  /** True when a client should not announce this result (every GET, and background mutations). */
  silent: boolean;
  data: T;
  meta?: PaginationMeta;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  errorCode: ErrorCode;
  /** errorCode translated in the request's language. */
  message: string;
  details?: Record<string, unknown>;
  path: string;
  timestamp: string;
}
