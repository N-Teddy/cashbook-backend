import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { CollectionStatus } from '../../../common/enums/collection-status.enum';

export class QueryCollectionsDto {
  @ApiPropertyOptional({ description: 'Include archived collections in results', default: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  includeArchived?: boolean = false;

  @ApiPropertyOptional({ description: 'Filter by collection status', enum: CollectionStatus })
  @IsOptional()
  @IsEnum(CollectionStatus)
  status?: CollectionStatus;

  @ApiPropertyOptional({ description: 'Filter by active focus state' })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  isFocus?: boolean;

  @ApiPropertyOptional({ description: 'Search by collection name or description' })
  @IsOptional()
  @IsString()
  search?: string;
}
