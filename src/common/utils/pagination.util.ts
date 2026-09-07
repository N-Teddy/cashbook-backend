import { SelectQueryBuilder } from 'typeorm';

export interface PaginationOptions {
  page?: number;
  limit?: number;
}

import { ObjectLiteral } from 'typeorm';

export function applyPagination<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  options: PaginationOptions,
): SelectQueryBuilder<T> {
  const page = options.page || 1;
  const limit = options.limit || 20;
  const skip = (page - 1) * limit;
  return qb.skip(skip).take(limit);
}
