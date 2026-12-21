import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class QueryReportsDto {
  @ApiPropertyOptional({ example: '2026-01-01', description: 'Start date (YYYY-MM-DD)' })
  @IsDateString({ strict: true })
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'End date (YYYY-MM-DD)' })
  @IsDateString({ strict: true })
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Only what was paid from or received in this fund' })
  @IsUUID()
  @IsOptional()
  fundId?: string;
}
