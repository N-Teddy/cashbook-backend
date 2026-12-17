import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class ExecuteTemplateDto {
  @ApiPropertyOptional({ example: 2000, description: 'Override template amount' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;

  @ApiPropertyOptional({
    example: '2026-09-03T10:00:00Z',
    description: 'Transaction execution timestamp',
  })
  @IsDateString({ strict: true })
  @IsOptional()
  date?: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Override account ID',
  })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({
    example: 'Special breakfast with client',
    description: 'Override description',
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;
}
