import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsOptionalNotNull } from '../../../common/decorators/is-optional-not-null.decorator';
import { AccountType } from '../../../common/enums/account-type.enum';

export class UpdateAccountDto {
  @ApiPropertyOptional({
    example: 'Updated Bank Account Name',
    description: 'Account display name',
  })
  @IsString()
  @IsOptionalNotNull()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    enum: AccountType,
    example: AccountType.BANK,
    description: 'Type of physical account',
  })
  @IsEnum(AccountType)
  @IsOptionalNotNull()
  type?: AccountType;

  @ApiPropertyOptional({ example: '9876543210', description: 'Account or phone number associated' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  accountNumber?: string;

  @ApiPropertyOptional({ example: 'UBA Cameroon', description: 'Financial institution name' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  institutionName?: string;

  @ApiPropertyOptional({ example: true, description: 'Set as default account for transactions' })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;

  @ApiPropertyOptional({ example: 'account-balance', description: 'Icon identifier' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  icon?: string;

  @ApiPropertyOptional({ example: '#1565C0', description: 'Hex color string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;

  @ApiPropertyOptional({ example: 'Updated notes', description: 'Account notes' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}
