import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';
import { AccountType } from '../../../common/enums/account-type.enum';

export class QueryAccountsDto {
  @ApiPropertyOptional({ example: false, description: 'Include archived accounts in list' })
  @IsOptionalBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional({ enum: AccountType, description: 'Filter by account type' })
  @IsOptional()
  @IsEnum(AccountType)
  type?: AccountType;
}
