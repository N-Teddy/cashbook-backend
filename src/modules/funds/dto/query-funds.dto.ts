import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';
import { FundType } from '../../../common/enums/fund-type.enum';

export class QueryFundsDto {
  @ApiPropertyOptional({ example: false, description: 'Include archived funds in response' })
  @IsOptionalBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional({ enum: FundType, description: 'Filter by logical fund type' })
  @IsOptional()
  @IsEnum(FundType)
  type?: FundType;
}
