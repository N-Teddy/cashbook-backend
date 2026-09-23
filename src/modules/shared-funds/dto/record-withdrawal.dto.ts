import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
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

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Optional source physical account ID from which cash is drawn',
  })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({ example: 'Hotel deposit payment', description: 'Withdrawal note/purpose' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}
