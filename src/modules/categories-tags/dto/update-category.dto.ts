import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CategoryType } from '../../../common/enums/category-type.enum';

export class UpdateCategoryDto {
  @ApiProperty({
    example: 'Photography Gear',
    required: false,
    description: 'Updated category display name',
  })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  name?: string;

  @ApiProperty({ enum: CategoryType, required: false, description: 'Updated category domain type' })
  @IsEnum(CategoryType)
  @IsOptional()
  type?: CategoryType;

  @ApiProperty({ example: 'camera-alt', required: false, description: 'Updated icon identifier' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  icon?: string;

  @ApiProperty({ example: '#50E3C2', required: false, description: 'Updated color string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;
}
