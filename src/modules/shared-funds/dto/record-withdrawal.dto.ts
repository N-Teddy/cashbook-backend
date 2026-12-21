import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsSupportedCurrency, IsValidCurrencyAmount } from '../../reference/decorators';
import { SharedEntryLabelsDto } from './shared-entry-labels.dto';

export class RecordWithdrawalDto extends SharedEntryLabelsDto {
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

  @ApiPropertyOptional({ example: 'Weekend accommodation', description: 'Withdrawal note' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ example: 'Hotel deposit', description: 'What the money was used for' })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  purpose?: string;

  @ApiPropertyOptional({ description: 'Money handed to a beneficiary rather than spent' })
  @IsBoolean()
  @IsOptional()
  handoff?: boolean;

  @ApiPropertyOptional({ description: 'Who received the money: contact person ID' })
  @IsUUID()
  @IsOptional()
  personId?: string;

  @ApiPropertyOptional({ example: 'Thomas M.', description: 'Who received the money: a name only' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  tempContributorName?: string;
}
