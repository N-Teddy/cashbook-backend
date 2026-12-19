import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

/** Moves cash of one account between a fund and the money no fund holds (allocate / release). */
export class MoveFundCashDto {
  @ApiProperty({ description: 'Physical account whose cash is set aside or released' })
  @IsUUID()
  accountId: string;

  @ApiProperty({ example: 50000 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ example: '2026-09-03T10:00:00Z' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiPropertyOptional({ example: 'Set aside for the trip' })
  @IsOptional()
  @IsString()
  description?: string;
}
