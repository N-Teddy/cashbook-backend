import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Length, Matches } from 'class-validator';

export class CreateProfileDto {
  @ApiProperty({ example: 'Personal', description: 'Profile display name' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'https://example.com/avatar.jpg', required: false })
  @IsString()
  @IsOptional()
  avatarUrl?: string;

  @ApiProperty({ example: 'CM', description: '2-letter country ISO code' })
  @IsString()
  @Length(2, 2)
  country: string;

  @ApiProperty({ example: 'XAF', description: '3-letter currency ISO code' })
  @IsString()
  @Length(3, 3)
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
