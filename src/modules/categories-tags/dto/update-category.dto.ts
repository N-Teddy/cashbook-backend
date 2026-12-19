import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsOptionalNotNull } from '../../../common/decorators/is-optional-not-null.decorator';
import { CategoryPurpose } from '../../../common/enums/category-purpose.enum';
import { CategoryType } from '../../../common/enums/category-type.enum';

export class UpdateCategoryDto {
  @ApiProperty({
    example: 'Photography Gear',
    required: false,
    description: 'Updated category display name',
  })
  @IsString()
  @IsOptionalNotNull()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiProperty({ enum: CategoryType, required: false, description: 'Updated category domain type' })
  @IsEnum(CategoryType)
  @IsOptionalNotNull()
  type?: CategoryType;

  @ApiProperty({
    enum: CategoryPurpose,
    required: false,
    description: 'Entries the category is offered for (expense, income or both)',
  })
  @IsEnum(CategoryPurpose)
  @IsOptionalNotNull()
  purpose?: CategoryPurpose;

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
