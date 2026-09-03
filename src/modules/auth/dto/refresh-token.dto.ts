import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiPropertyOptional({
    description: 'JWT Refresh Token string (optional if sent via HTTP-only cookie)',
  })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
