import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { IsOptionalNotNull } from '../../../common/decorators/is-optional-not-null.decorator';
import { SharedFundStatus } from '../../../common/enums/shared-fund-status.enum';

export class UpdateSharedFundDto {
  @ApiPropertyOptional({ example: 'Updated Trip Name', description: 'Shared fund display name' })
  @IsString()
  @IsOptionalNotNull()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ example: 'Updated trip description', description: 'Detailed description' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 600000, description: 'Updated target amount' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  targetAmount?: number;

  @ApiPropertyOptional({
    enum: SharedFundStatus,
    example: SharedFundStatus.OPEN,
    description: 'Status lifecycle transition',
  })
  @IsEnum(SharedFundStatus)
  @IsOptional()
  status?: SharedFundStatus;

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
