import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { IsOptionalNotNull } from '../../../common/decorators/is-optional-not-null.decorator';
import { PlaceType } from '../../../common/enums/place-type.enum';
import { CreatePlaceDto } from './create-place.dto';

export class UpdatePlaceDto extends PartialType(OmitType(CreatePlaceDto, ['type'] as const), {
  skipNullProperties: false,
}) {
  // Create defaults a missing/null type to custom; on update null is rejected, not stored.
  @ApiPropertyOptional({ description: 'Category/type of place', enum: PlaceType })
  @IsOptionalNotNull()
  @IsEnum(PlaceType)
  type?: PlaceType;
}
