import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

/** Optional period of a place or collection summary. */
export class SummaryQueryDto {
  @ApiPropertyOptional({ description: 'Only transactions on or after this ISO date' })
  @IsDateString({ strict: true })
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Only transactions on or before this ISO date' })
  @IsDateString({ strict: true })
  @IsOptional()
  endDate?: string;
}
