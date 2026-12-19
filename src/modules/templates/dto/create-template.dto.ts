import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { TransactionType } from '../../../common/enums/transaction-type.enum';

export const TEMPLATE_COLLECTION_POLICIES = ['focus', 'specific', 'none'] as const;
export type TemplateCollectionPolicy = (typeof TEMPLATE_COLLECTION_POLICIES)[number];

export class CreateTemplateDto {
  @ApiProperty({ example: 'Breakfast at Bakery', description: 'Template name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiPropertyOptional({ example: 1500, description: 'Default template amount' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;

  @ApiPropertyOptional({ example: 'XAF', description: 'Currency code' })
  @IsString()
  @IsOptional()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional({ example: 'uuid', description: 'Associated default account ID' })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({ example: 'uuid', description: 'Associated default fund ID' })
  @IsUUID()
  @IsOptional()
  fundId?: string;

  @ApiPropertyOptional({ example: 'uuid', description: 'Associated default collection ID' })
  @IsUUID()
  @IsOptional()
  collectionId?: string;

  @ApiPropertyOptional({ example: 'uuid', description: 'Associated default place ID' })
  @IsUUID()
  @IsOptional()
  placeId?: string;

  @ApiPropertyOptional({ example: 'food-dining', description: 'Associated default category slug' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  categorySlug?: string;

  @ApiPropertyOptional({
    example: 'Daily morning coffee & croissant',
    description: 'Default description',
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ description: 'Transfer templates: destination account' })
  @IsUUID()
  @IsOptional()
  toAccountId?: string;

  @ApiPropertyOptional({ description: 'Gift templates: the person' })
  @IsUUID()
  @IsOptional()
  personId?: string;

  @ApiPropertyOptional({ description: 'Gift templates: true when the gift is received' })
  @IsBoolean()
  @IsOptional()
  received?: boolean;

  @ApiPropertyOptional({ description: 'Show in the favorites' })
  @IsBoolean()
  @IsOptional()
  favorite?: boolean;

  @ApiPropertyOptional({ enum: TEMPLATE_COLLECTION_POLICIES })
  @IsIn(TEMPLATE_COLLECTION_POLICIES)
  @IsOptional()
  collectionPolicy?: TemplateCollectionPolicy;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tagSlugs?: string[];
}
