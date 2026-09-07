import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';
import { CollectionStatus } from '../../../common/enums/collection-status.enum';

export class QueryCollectionsDto {
  @ApiPropertyOptional({ description: 'Include archived collections in results', default: false })
  @IsOptionalBoolean()
  includeArchived?: boolean = false;

  @ApiPropertyOptional({ description: 'Filter by collection status', enum: CollectionStatus })
  @IsOptional()
  @IsEnum(CollectionStatus)
  status?: CollectionStatus;

  @ApiPropertyOptional({ description: 'Filter by active focus state' })
  @IsOptionalBoolean()
  isFocus?: boolean;

  @ApiPropertyOptional({ description: 'Search by collection name or description' })
  @IsOptional()
  @IsString()
  search?: string;
}
