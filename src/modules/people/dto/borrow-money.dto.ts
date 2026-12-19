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

export class BorrowMoneyDto {
  @ApiProperty({
    description: 'Account ID into which borrowed money is deposited (UUID)',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ description: 'Amount borrowed (strictly > 0)', example: 10000 })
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
    description: 'Notes or details about the borrowed money',
    example: 'Borrowed for rent short-fall',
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
