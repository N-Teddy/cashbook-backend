import { applyDecorators } from '@nestjs/common';
import { IsByteLength, IsString, Matches } from 'class-validator';

/** New-password rule: 8–72 bytes (bcrypt ignores bytes past 72), at least one letter and one digit. */
export const IsPassword = () =>
  applyDecorators(
    IsString(),
    IsByteLength(8, 72, { message: 'Password must be between 8 and 72 bytes long' }),
    Matches(/(?=.*\p{L})(?=.*\d)/u, { message: 'Password must contain a letter and a digit' }),
  );
