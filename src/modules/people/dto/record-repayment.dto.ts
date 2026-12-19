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
import { RepaymentDirection } from '../../../common/enums';

/** What to do with the part of a repayment above the outstanding debt. */
export enum RepaymentOverpayment {
  /** The excess is a gift (no debt remains). */
  GIFT = 'gift',
  /** The excess becomes a debt in the other direction. */
  NEW_DEBT = 'new_debt',
}

export class RecordRepaymentDto {
  @ApiProperty({
    description: 'Account ID associated with the repayment (UUID)',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ description: 'Repayment amount (strictly > 0)', example: 2500 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({
    enum: RepaymentDirection,
    description: 'Repayment direction: RECEIVED (contact pays back) or PAID (user pays back)',
    example: RepaymentDirection.RECEIVED,
  })
  @IsEnum(RepaymentDirection)
  @IsNotEmpty()
  direction: RepaymentDirection;

  @ApiPropertyOptional({
    description: 'Transaction date (ISO 8601 string, defaults to current time)',
    example: '2026-09-03T12:00:00.000Z',
  })
  @IsDateString({ strict: true })
  @IsOptional()
  date?: string;

  @ApiPropertyOptional({ description: 'Notes or receipt details', example: 'Partial repayment' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({
    enum: RepaymentOverpayment,
    description:
      'Required only when the amount is above the outstanding debt: treat the excess as a gift or as a new debt the other way.',
  })
  @IsEnum(RepaymentOverpayment)
  @IsOptional()
  overpayment?: RepaymentOverpayment;

  @ApiPropertyOptional({
    description:
      'Fund the money comes from (outgoing) or is allocated to (incoming). Omit for unallocated cash.',
  })
  @IsUUID()
  @IsOptional()
  fundId?: string;
}
