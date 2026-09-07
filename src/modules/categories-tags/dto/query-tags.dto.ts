import { ApiProperty } from '@nestjs/swagger';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';

export class QueryTagsDto {
  @ApiProperty({ required: false, example: false, description: 'Include archived tags in list' })
  @IsOptionalBoolean()
  includeArchived?: boolean;
}
