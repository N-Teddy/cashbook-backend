import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSharedFundDto {
  @ApiProperty({ example: 'Annual Family Trip 2026', description: 'Name of the shared fund' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    example: 'Contributions pooled for the family beach trip',
    description: 'Detailed description',
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 500000, description: 'Target collection amount' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  targetAmount?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Permanent lock flag: if false, refunds are prohibited',
  })
  @IsBoolean()
  @IsOptional()
  isRefundable?: boolean;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Optional default receiving account ID for contributions',
  })
  @IsUUID()
  @IsOptional()
  defaultAccountId?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether withdrawals are permitted from this shared fund',
  })
  @IsBoolean()
  @IsOptional()
  allowWithdrawals?: boolean;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Optional linked logical fund ID',
  })
  @IsUUID()
  @IsOptional()
  fundId?: string;

  @ApiPropertyOptional({ example: 'plane', description: 'Icon identifier' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  icon?: string;

  @ApiPropertyOptional({ example: 'sky', description: 'Colour name or hex string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;
}
