import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class LendMoneyDto {
  @ApiProperty({
    description: 'Account ID from which money is lent (UUID)',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ description: 'Amount lent (strictly > 0)', example: 5000 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({
    description: 'Transaction date (ISO 8601 string, defaults to current time)',
    example: '2026-09-03T12:00:00.000Z',
  })
  @IsDateString({ strict: true })
  @IsOptional()
  date?: string;

  @ApiPropertyOptional({
    description: 'Notes or details about the loan',
    example: 'Lent for lunch',
  })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({
    description:
      'Fund the money comes from (outgoing) or is allocated to (incoming). Omit for unallocated cash.',
  })
  @IsUUID()
  @IsOptional()
  fundId?: string;
}
