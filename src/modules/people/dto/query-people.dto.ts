import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';

export class QueryPeopleDto {
  @ApiPropertyOptional({ description: 'Include archived people in results', default: false })
  @IsOptionalBoolean()
  includeArchived?: boolean = false;

  @ApiPropertyOptional({ description: 'Search by person name or relationship' })
  @IsOptional()
  @IsString()
  search?: string;
}
