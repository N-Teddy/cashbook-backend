import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

const clamp =
  (min: number, max: number) =>
  ({ value }: { value: unknown }) =>
    value === undefined || value === '' ? undefined : Math.min(max, Math.max(min, Number(value)));

/** Fund statement clamps out-of-range paging (spec) instead of rejecting it like other lists. */
export class FundStatementQueryDto {
  @ApiPropertyOptional({
    description: 'Page number (default: 1, values below 1 become 1)',
    default: 1,
  })
  @Transform(clamp(1, Number.MAX_SAFE_INTEGER))
  @IsInt()
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Items per page (default: 20, clamped to 1..100)',
    default: 20,
  })
  @Transform(clamp(1, 100))
  @IsInt()
  @IsOptional()
  limit?: number = 20;
}
