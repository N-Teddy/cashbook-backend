import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { FundType } from '../../../common/enums/fund-type.enum';

export class CreateFundDto {
  @ApiProperty({ example: 'Emergency Savings', description: 'Logical fund display name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: FundType, example: FundType.PERSONAL, description: 'Logical fund type' })
  @IsEnum(FundType)
  type: FundType;

  @ApiPropertyOptional({ example: 1000000, description: 'Target amount for savings or goal funds' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  targetAmount?: number;

  @ApiPropertyOptional({
    example: '2026-12-31T23:59:59Z',
    description: 'Target date to reach goal',
  })
  @IsDateString()
  @IsOptional()
  targetDate?: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Set as default logical fund for unallocated income',
  })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;

  @ApiPropertyOptional({ example: 'piggy-bank', description: 'Icon identifier' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  icon?: string;

  @ApiPropertyOptional({ example: '#4CAF50', description: 'Hex color string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;

  @ApiPropertyOptional({
    example: 'Fund for rainy day expenses',
    description: 'Notes or description',
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({
    example: 500,
    description: 'Initial starting amount for the fund',
  })
  @IsNumber()
  @Min(0.01)
  @IsOptional()
  initialAmount?: number;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Source physical account UUID for initial amount',
  })
  @IsUUID()
  @IsOptional()
  sourceAccountId?: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174001',
    description: 'Source logical fund UUID to reallocate initial amount from',
  })
  @IsUUID()
  @IsOptional()
  sourceFundId?: string;
}
