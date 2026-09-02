import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class QueryPeopleDto {
  @ApiPropertyOptional({ description: 'Include archived people in results', default: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  includeArchived?: boolean = false;

  @ApiPropertyOptional({ description: 'Search by person name or relationship' })
  @IsOptional()
  @IsString()
  search?: string;
}
