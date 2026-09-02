import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { FundType } from '../../../common/enums/fund-type.enum';

export class UpdateFundDto {
  @ApiPropertyOptional({ example: 'Updated Fund Name', description: 'Logical fund display name' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    enum: FundType,
    example: FundType.TRAVEL,
    description: 'Logical fund type',
  })
  @IsEnum(FundType)
  @IsOptional()
  type?: FundType;

  @ApiPropertyOptional({ example: 1500000, description: 'Target goal amount' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  targetAmount?: number;

  @ApiPropertyOptional({ example: '2027-06-30T23:59:59Z', description: 'Target date' })
  @IsDateString()
  @IsOptional()
  targetDate?: string;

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
}
