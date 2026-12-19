import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  isISO8601,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Strings must be real calendar dates (2026-02-30 stays a string and fails IsDate). */
const toStrictDate = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? isISO8601(value, { strict: true })
      ? new Date(value)
      : value
    : value == null
      ? value
      : new Date(value as number);

import { CollectionStatus } from '../../../common/enums/collection-status.enum';

export const COLLECTION_COVERS = [
  'travel',
  'wedding',
  'construction',
  'business',
  'celebration',
  'custom',
] as const;

export class CreateCollectionDto {
  @ApiProperty({ description: 'Name of the collection/event', example: 'Summer Vacation 2026' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ description: 'Description or purpose of the collection' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'URL or path to collection image' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({
    description: 'Illustrated cover used when there is no photo',
    enum: COLLECTION_COVERS,
  })
  @IsOptional()
  @IsIn(COLLECTION_COVERS)
  cover?: string;

  @ApiPropertyOptional({ description: 'Color tag for collection', example: '#E91E63' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  color?: string;

  @ApiPropertyOptional({
    description: 'Workflow status',
    enum: CollectionStatus,
    default: CollectionStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(CollectionStatus)
  status?: CollectionStatus;

  @ApiPropertyOptional({
    description: 'Set as Active Focus Collection (Focus Mode)',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isFocus?: boolean;

  @ApiPropertyOptional({
    description: 'Event start date (ISO string)',
    example: '2026-06-01T00:00:00.000Z',
  })
  @IsOptional()
  @Transform(toStrictDate)
  @IsDate()
  startDate?: Date;

  @ApiPropertyOptional({
    description: 'Event end date (ISO string)',
    example: '2026-06-15T00:00:00.000Z',
  })
  @IsOptional()
  @Transform(toStrictDate)
  @IsDate()
  endDate?: Date;
}
