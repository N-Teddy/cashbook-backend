import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { AccountType } from '../../../common/enums/account-type.enum';
import { IsSupportedCurrency } from '../../reference/decorators';

export class CreateAccountDto {
  @ApiProperty({ example: 'Main Bank Account', description: 'Account display name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    enum: AccountType,
    example: AccountType.BANK,
    description: 'Type of physical financial account',
  })
  @IsEnum(AccountType)
  type: AccountType;

  @ApiProperty({
    example: 'XAF',
    description: 'Account currency (must match profile base currency)',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty()
  @IsSupportedCurrency()
  currency: string;

  @ApiPropertyOptional({ example: '1234567890', description: 'Account or phone number associated' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  accountNumber?: string;

  @ApiPropertyOptional({
    example: 'Afriland First Bank',
    description: 'Financial institution or provider name',
  })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  institutionName?: string;

  @ApiPropertyOptional({ example: false, description: 'Set as default account for transactions' })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;

  @ApiPropertyOptional({
    example: 50000,
    description: 'Initial balance for opening balance record',
  })
  @IsNumber()
  @Min(0)
  @IsOptional()
  initialBalance?: number;

  @ApiPropertyOptional({ example: 'account-balance', description: 'Icon identifier' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  icon?: string;

  @ApiPropertyOptional({ example: '#2E7D32', description: 'Hex color representation' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;

  @ApiPropertyOptional({
    example: 'Primary operating bank account',
    description: 'Optional account notes',
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}
