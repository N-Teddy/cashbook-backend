import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  IsSupportedCountry,
  IsSupportedCurrency,
  IsValidCountryCurrency,
} from '../../reference/decorators';

export class CreateProfileDto {
  @ApiProperty({ example: 'Personal', description: 'Profile display name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'https://example.com/avatar.jpg', required: false })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @IsOptional()
  avatarUrl?: string;

  @ApiProperty({ example: 'CM', description: '2-letter country ISO code' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsSupportedCountry()
  country: string;

  @ApiProperty({ example: 'XAF', description: '3-letter currency ISO code' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsSupportedCurrency()
  @IsValidCountryCurrency('country')
  currency: string;

  @ApiProperty({ example: false, required: false })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;

  @ApiProperty({ example: false, required: false })
  @IsBoolean()
  @IsOptional()
  isLockEnabled?: boolean;

  @ApiProperty({ example: false, required: false })
  @IsBoolean()
  @IsOptional()
  isBiometricEnabled?: boolean;

  @ApiProperty({
    example: '1234',
    description: '4 or 6-digit numeric PIN passcode',
    required: false,
  })
  @IsString()
  @IsOptional()
  @Matches(/^\d{4}(\d{2})?$/, { message: 'PIN must consist of exactly 4 or 6 numeric digits' })
  pin?: string;
}
