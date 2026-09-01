import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyPinDto {
  @ApiProperty({ example: '1234', description: '4 or 6-digit numeric PIN' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4}(\d{2})?$/, { message: 'PIN must consist of exactly 4 or 6 numeric digits' })
  pin: string;
}
