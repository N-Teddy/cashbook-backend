import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class ResetPinDto {
  @ApiProperty({ example: '123456', description: '6-digit email OTP verification code' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, { message: 'OTP verification code must consist of exactly 6 digits' })
  code: string;

  @ApiProperty({ example: '5678', description: 'New 4 or 6-digit numeric PIN' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4}(\d{2})?$/, { message: 'New PIN must consist of exactly 4 or 6 numeric digits' })
  newPin: string;
}
