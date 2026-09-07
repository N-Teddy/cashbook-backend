import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export function IsOptionalBoolean() {
  return applyDecorators(
    IsOptional(),
    IsBoolean(),
    Transform(({ value }) => value === 'true' || value === true),
  );
}
