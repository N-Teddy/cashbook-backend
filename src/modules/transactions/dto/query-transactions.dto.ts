import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { IsOptionalBoolean } from '../../../common/decorators/is-boolean-transform.decorator';
import { TransactionType } from '../../../common/enums/transaction-type.enum';

export class QueryTransactionsDto {
  @ApiPropertyOptional({ description: 'Filter by Account ID' })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({ description: 'Filter by Fund ID' })
  @IsUUID()
  @IsOptional()
  fundId?: string;

  @ApiPropertyOptional({ description: 'Filter by Collection ID' })
  @IsUUID()
  @IsOptional()
  collectionId?: string;

  @ApiPropertyOptional({ description: 'Filter by Template ID' })
  @IsUUID()
  @IsOptional()
  templateId?: string;

  @ApiPropertyOptional({ description: 'Filter by Place ID' })
  @IsUUID()
  @IsOptional()
  placeId?: string;

  @ApiPropertyOptional({ description: 'Filter by Category slug' })
  @IsString()
  @IsOptional()
  categorySlug?: string;

  @ApiPropertyOptional({ description: 'Filter by Tag slug' })
  @IsString()
  @IsOptional()
  tagSlug?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Tag slugs (repeated or comma-separated); entries must carry all of them',
  })
  @IsOptional()
  @Transform(({ value }) =>
    (Array.isArray(value) ? value : String(value).split(',')).filter(Boolean),
  )
  @IsArray()
  @IsString({ each: true })
  tagSlugs?: string[];

  @ApiPropertyOptional({ description: 'Only income and expenses that have no category' })
  @IsOptionalBoolean()
  uncategorized?: boolean;

  @ApiPropertyOptional({ description: 'Only entries without any tag' })
  @IsOptionalBoolean()
  untagged?: boolean;

  @ApiPropertyOptional({ description: 'Filter by associated Person ID' })
  @IsUUID()
  @IsOptional()
  personId?: string;

  @ApiPropertyOptional({
    description: 'Search keyword across description, category or account name',
  })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ enum: TransactionType, description: 'Filter by Transaction Type' })
  @IsEnum(TransactionType)
  @IsOptional()
  type?: TransactionType;

  @ApiPropertyOptional({ description: 'Filter transactions on or after this ISO date' })
  @IsDateString({ strict: true })
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Filter transactions on or before this ISO date' })
  @IsDateString({ strict: true })
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Filter by reversal status' })
  @IsOptionalBoolean()
  isReversed?: boolean;

  @ApiPropertyOptional({ description: 'Include archived transactions' })
  @IsOptionalBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional({ description: 'Page number (default: 1)', default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Number of items per page (default: 20, max: 100)',
    default: 20,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number = 20;
}
