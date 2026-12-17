import { ValidateIf } from 'class-validator';

/**
 * Optional on PATCH, but an explicit null is validated (and rejected) instead of skipped.
 * Use for fields backed by NOT NULL columns, where IsOptional() would let null reach the DB.
 */
export const IsOptionalNotNull = () => ValidateIf((_, value) => value !== undefined);
