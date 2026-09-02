import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleAuthDto {
  @ApiProperty({
    example: 'eyJhbGciOiJSUzI1NiIs...',
    description: 'Google OAuth ID Token received from Google SDK / client',
  })
  @IsString()
  @IsNotEmpty()
  idToken: string;
}
