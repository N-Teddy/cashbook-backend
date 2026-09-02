import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { PlaceType } from '../../../common/enums/place-type.enum';

export class QueryPlacesDto {
  @ApiPropertyOptional({ description: 'Include archived places in results', default: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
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
