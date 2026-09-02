import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { SharedFundStatus } from '../../../common/enums/shared-fund-status.enum';

export class UpdateSharedFundDto {
  @ApiPropertyOptional({ example: 'Updated Trip Name', description: 'Shared fund display name' })
  @IsString()
  @IsOptional()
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
}
