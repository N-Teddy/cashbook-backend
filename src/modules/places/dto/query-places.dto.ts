import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';
import { PlaceType } from '../../../common/enums/place-type.enum';

export class QueryPlacesDto {
  @ApiPropertyOptional({ description: 'Include archived places in results', default: false })
  @IsOptionalBoolean()
  includeArchived?: boolean = false;

  @ApiPropertyOptional({ description: 'Filter by place type', enum: PlaceType })
  @IsOptional()
  @IsEnum(PlaceType)
  type?: PlaceType;

  @ApiPropertyOptional({ description: 'Search by place name or description' })
  @IsOptional()
  @IsString()
  search?: string;
}
