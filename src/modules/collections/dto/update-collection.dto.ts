import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { IsOptionalNotNull } from '../../../common/decorators/is-optional-not-null.decorator';
import { CollectionStatus } from '../../../common/enums/collection-status.enum';
import { CreateCollectionDto } from './create-collection.dto';

export class UpdateCollectionDto extends PartialType(
  OmitType(CreateCollectionDto, ['status'] as const),
  {
    skipNullProperties: false,
  },
) {
  // Create defaults a missing/null status to active; on update null is rejected, not stored.
  @ApiPropertyOptional({ description: 'Workflow status', enum: CollectionStatus })
  @IsOptionalNotNull()
  @IsEnum(CollectionStatus)
  status?: CollectionStatus;
}
