import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { CategoryPurpose } from '../../../common/enums/category-purpose.enum';
import { CategoryType } from '../../../common/enums/category-type.enum';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Camera Gear', description: 'Category display name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    enum: CategoryType,
    example: CategoryType.OPTIONAL,
    required: false,
    description: 'Category domain type (fixed or optional). Defaults to optional.',
  })
  @IsEnum(CategoryType)
  @IsOptional()
  type?: CategoryType;

  @ApiProperty({
    enum: CategoryPurpose,
    required: false,
    description: 'Entries the category is offered for (expense, income or both)',
  })
  @IsEnum(CategoryPurpose)
  @IsOptional()
  purpose?: CategoryPurpose;

  @ApiProperty({ example: 'camera', required: false, description: 'Icon identifier or SVG name' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  icon?: string;

  @ApiProperty({ example: '#4A90E2', required: false, description: 'Hex color string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;
}
