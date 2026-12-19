import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { GiftDirection } from '../../../common/enums';

export class RecordGiftDto {
  @ApiProperty({
    description: 'Account ID associated with the gift transaction (UUID)',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ description: 'Gift amount (strictly > 0)', example: 10000 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({
    enum: GiftDirection,
    description: 'Gift direction: GIVEN (user gave gift) or RECEIVED (user received gift)',
    example: GiftDirection.GIVEN,
  })
  @IsEnum(GiftDirection)
  @IsNotEmpty()
  direction: GiftDirection;

  @ApiPropertyOptional({
    description: 'Transaction date (ISO 8601 string, defaults to current time)',
    example: '2026-09-03T12:00:00.000Z',
  })
  @IsDateString({ strict: true })
  @IsOptional()
  date?: string;

  @ApiPropertyOptional({ description: 'Notes or occasion details', example: 'Birthday gift' })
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
