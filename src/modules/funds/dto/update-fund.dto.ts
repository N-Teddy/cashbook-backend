import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { IsOptionalNotNull } from '../../../common/decorators/is-optional-not-null.decorator';
import { FundType } from '../../../common/enums/fund-type.enum';

export class UpdateFundDto {
  @ApiPropertyOptional({ example: 'Updated Fund Name', description: 'Logical fund display name' })
  @IsString()
  @IsOptionalNotNull()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    enum: FundType,
    example: FundType.TRAVEL,
    description: 'Logical fund type',
  })
  @IsEnum(FundType)
  @IsOptionalNotNull()
  type?: FundType;

  @ApiPropertyOptional({ example: true, description: 'Set as default logical fund' })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;

  @ApiPropertyOptional({ example: 'airplane', description: 'Icon identifier' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  icon?: string;

  @ApiPropertyOptional({ example: '#00BCD4', description: 'Hex color string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;

  @ApiPropertyOptional({ example: 'Updated description', description: 'Fund notes' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({
    example: 250000,
    description: 'Savings target amount (null removes it)',
    type: Number,
    nullable: true,
  })
  @IsNumber()
  @Min(0.01)
  @IsOptional()
  goalAmount?: number | null;

  @ApiPropertyOptional({
    example: '2027-06-30',
    description: 'Date to reach the target by (null removes it)',
    type: String,
    nullable: true,
  })
  @IsDateString({ strict: true })
  @IsOptional()
  goalDate?: string | null;
}
