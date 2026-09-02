import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { SharedFundStatus } from '../../../common/enums/shared-fund-status.enum';

export class QuerySharedFundsDto {
  @ApiPropertyOptional({ enum: SharedFundStatus, description: 'Filter by shared fund status' })
  @IsEnum(SharedFundStatus)
  @IsOptional()
  status?: SharedFundStatus;

  @ApiPropertyOptional({ example: false, description: 'Include archived shared funds' })
  @IsBoolean()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  includeArchived?: boolean;
}
