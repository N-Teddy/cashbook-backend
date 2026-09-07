import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptionalBoolean } from '../../common/decorators/is-boolean-transform.decorator';

export class BaseQueryDto {
  @ApiPropertyOptional({ description: 'Include archived items in results', default: false })
  @IsOptionalBoolean()
  includeArchived?: boolean = false;
}
