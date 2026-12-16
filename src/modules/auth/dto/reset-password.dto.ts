import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { IsPassword } from '../../../common/decorators/is-password.decorator';

export class ResetPasswordDto {
  @ApiProperty({
    example: 'eyJhbGciOi...',
    description: 'Signed reset token issued after OTP verification',
  })
  @IsString()
  @IsNotEmpty()
  resetToken: string;

  @ApiProperty({ example: 'newPassword123' })
  @IsPassword()
  newPassword: string;
}
