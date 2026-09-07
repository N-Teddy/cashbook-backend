import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';
import { CategoryType } from '../../../common/enums/category-type.enum';

export class QueryCategoriesDto {
  @ApiProperty({
    required: false,
    example: false,
    description: 'Include archived categories in list',
  })
  @IsOptionalBoolean()
  includeArchived?: boolean;

  @ApiProperty({ enum: CategoryType, required: false, description: 'Filter by category type' })
  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType;
}
