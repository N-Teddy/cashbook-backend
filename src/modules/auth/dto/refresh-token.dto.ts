import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({ description: 'JWT Refresh Token string' })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
