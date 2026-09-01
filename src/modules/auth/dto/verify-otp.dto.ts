import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty, IsString, Length } from 'class-validator';
import { OtpType } from '../../../database/entities/email-otp.entity';

export class VerifyOtpDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: '123456', description: '6-digit OTP verification code' })
  @IsString()
  @Length(6, 6)
  code: string;

  @ApiProperty({ enum: OtpType, example: OtpType.EMAIL_VERIFICATION, required: false })
  @IsEnum(OtpType)
  type?: OtpType = OtpType.EMAIL_VERIFICATION;
}
