import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional } from 'class-validator';

export class SyncPullDto {
  @ApiPropertyOptional({
    example: 1776500000,
    description: 'Timestamp since last sync pull (in seconds or ms)',
  })
  @IsNumber()
  @IsOptional()
  sinceTimestamp?: number;
}
