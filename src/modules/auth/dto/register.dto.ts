import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';
import { IsPassword } from '../../../common/decorators/is-password.decorator';

export class RegisterDto {
  @ApiProperty({ example: 'user@example.com', description: 'Valid email address' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: 'myPassword123',
    description: 'User chosen password',
  })
  @IsPassword()
  password: string;
}
