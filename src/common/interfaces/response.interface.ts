import { NotificationStyle, Severity } from '../constants/response-codes';

export interface StandardResponse<T> {
  success: true;
  code: number;
  messageKey: string;
  message: string;
  notificationStyle?: NotificationStyle;
  silent?: boolean;
  data: T;
}

export interface PaginationMeta {
  itemCount: number;
  totalItems: number;
  itemsPerPage: number;
  totalPages: number;
  currentPage: number;
}

export interface PaginatedResponse<T> {
  success: true;
  code: number;
  messageKey: string;
  message: string;
  notificationStyle?: NotificationStyle;
  silent?: boolean;
  data: T[];
  meta: PaginationMeta;
}

export interface ErrorResponsePayload {
  code: number;
  message: string;
  messageKey: string;
  severity: Severity;
  notificationStyle: NotificationStyle;
  details?: unknown;
  hint?: string;
  retryAfter?: number;
  timestamp: string;
  path: string;
}

export interface ErrorResponse {
  success: false;
  error: ErrorResponsePayload;
}
