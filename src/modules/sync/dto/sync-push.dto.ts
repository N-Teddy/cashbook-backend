import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsObject, IsOptional, ValidateNested } from 'class-validator';

export class SyncChangesDto {
  @ApiPropertyOptional({ description: 'Account entity changes' })
  @IsOptional()
  accounts?: Record<string, unknown>[];

  @ApiPropertyOptional({ description: 'Transaction entity changes' })
  @IsOptional()
  transactions?: Record<string, unknown>[];

  @ApiPropertyOptional({ description: 'Person entity changes' })
  @IsOptional()
  people?: Record<string, unknown>[];

  @ApiPropertyOptional({ description: 'Fund entity changes' })
  @IsOptional()
  funds?: Record<string, unknown>[];

  @ApiPropertyOptional({ description: 'Collection entity changes' })
  @IsOptional()
  collections?: Record<string, unknown>[];

  @ApiPropertyOptional({ description: 'Place entity changes' })
  @IsOptional()
  places?: Record<string, unknown>[];

  @ApiPropertyOptional({ description: 'Template entity changes' })
  @IsOptional()
  templates?: Record<string, unknown>[];
}

export class SyncPushDto {
  @ApiProperty({
    example: 1776512300,
    description: 'Timestamp of last client sync (in seconds or ms)',
  })
  @IsNumber()
  lastSyncTimestamp: number;

  @ApiProperty({ description: 'Changes object grouped by entity' })
  @IsObject()
  @ValidateNested()
  @Type(() => SyncChangesDto)
  changes: SyncChangesDto;
}
