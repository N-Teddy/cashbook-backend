import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

export class ChangePinDto {
  @ApiProperty({ example: '1234', description: 'Current PIN (if set)', required: false })
  @IsString()
  @IsOptional()
  oldPin?: string;

  @ApiProperty({ example: '5678', description: 'New 4 or 6-digit numeric PIN' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4}(\d{2})?$/, { message: 'New PIN must consist of exactly 4 or 6 numeric digits' })
  newPin: string;
}
