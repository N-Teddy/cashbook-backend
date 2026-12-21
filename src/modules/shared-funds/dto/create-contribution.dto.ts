import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsSupportedCurrency, IsValidCurrencyAmount } from '../../reference/decorators';
import { SharedEntryLabelsDto } from './shared-entry-labels.dto';

export class CreateContributionDto extends SharedEntryLabelsDto {
  @ApiProperty({ example: 25000, description: 'Contribution amount' })
  @IsNumber()
  @IsValidCurrencyAmount({ currencyField: 'currency' })
  amount: number;

  @ApiProperty({ example: 'XAF', description: 'Currency of the contribution' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty()
  @IsSupportedCurrency()
  currency: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Contact person ID from people book',
  })
  @IsUUID()
  @IsOptional()
  personId?: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Registered contributor profile ID (if app user)',
  })
  @IsUUID()
  @IsOptional()
  contributorProfileId?: string;

  @ApiPropertyOptional({
    example: 'Uncle Bob',
    description: 'Temporary text name for non-registered contributor',
  })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  tempContributorName?: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Optional receiving account ID where contribution is deposited',
  })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({ example: 'Cash contribution at dinner', description: 'Optional note' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}
