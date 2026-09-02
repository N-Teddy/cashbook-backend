import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { FundType } from '../../../common/enums/fund-type.enum';

export class QueryFundsDto {
  @ApiPropertyOptional({ example: false, description: 'Include archived funds in response' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional({ enum: FundType, description: 'Filter by logical fund type' })
  @IsOptional()
  @IsEnum(FundType)
  type?: FundType;
}
