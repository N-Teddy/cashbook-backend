import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsSupportedCurrency, IsValidCurrencyAmount } from '../../reference/decorators';

export class RecordWithdrawalDto {
  @ApiProperty({ example: 50000, description: 'Withdrawal amount' })
  @IsNumber()
  @IsValidCurrencyAmount({ currencyField: 'currency' })
  amount: number;

  @ApiProperty({ example: 'XAF', description: 'Currency of withdrawal' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty()
  @IsSupportedCurrency()
  currency: string;

  @ApiPropertyOptional({ example: 'Hotel deposit payment', description: 'Withdrawal note/purpose' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}
