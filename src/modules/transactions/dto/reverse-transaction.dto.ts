import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString } from 'class-validator';

export class ReverseTransactionDto {
  @ApiPropertyOptional({
    description: 'Reason for reversal',
    example: 'Duplicate transaction recorded by mistake',
  })
  @IsString()
  @IsOptional()
  reason?: string;

  @ApiPropertyOptional({
    description: 'Reversal date (ISO 8601 string, defaults to now)',
    example: '2026-09-02T13:00:00.000Z',
  })
  @IsDateString({ strict: true })
  @IsOptional()
  reversalDate?: string;
}
