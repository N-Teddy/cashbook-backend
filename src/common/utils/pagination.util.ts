import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

export interface PaginationOptions {
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: {
    itemCount: number;
    totalItems: number;
    itemsPerPage: number;
    totalPages: number;
    currentPage: number;
  };
}

export function applyPagination<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  options: PaginationOptions,
): SelectQueryBuilder<T> {
  const page = Math.max(1, options.page || 1);
  const limit = Math.max(1, options.limit || 20);
  const skip = (page - 1) * limit;
  return qb.skip(skip).take(limit);
}

export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  const safeLimit = Math.max(1, limit || 20);
  const safePage = Math.max(1, page || 1);
  const totalPages = Math.ceil(total / safeLimit) || 1;

  return {
    items,
    meta: {
      itemCount: items.length,
      totalItems: total,
      itemsPerPage: safeLimit,
      totalPages,
      currentPage: safePage,
    },
  };
}
