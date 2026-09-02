import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { CategoryType } from '../../../common/enums/category-type.enum';

export class QueryCategoriesDto {
  @ApiProperty({
    required: false,
    example: false,
    description: 'Include archived categories in list',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeArchived?: boolean;

  @ApiProperty({ enum: CategoryType, required: false, description: 'Filter by category type' })
  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType;
}
