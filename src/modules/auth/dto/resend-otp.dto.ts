import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty } from 'class-validator';
import { OtpType } from '../../../database/entities/email-otp.entity';

export class ResendOtpDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ enum: OtpType, example: OtpType.EMAIL_VERIFICATION, required: false })
  @IsEnum(OtpType)
  type?: OtpType = OtpType.EMAIL_VERIFICATION;
}
