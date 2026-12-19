import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Overrides for one use of a template. A field left out takes the template's value; null clears
 * an optional one (fund, category, place, collection) for this entry only.
 */
export class ExecuteTemplateDto {
  @ApiPropertyOptional({ example: 2000, description: 'Override template amount' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  amount?: number;

  @ApiPropertyOptional({ example: '2026-09-03T10:00:00Z', description: 'Transaction date' })
  @IsDateString({ strict: true })
  @IsOptional()
  date?: string;

  @ApiPropertyOptional({ description: 'Override account ID' })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({ description: 'Transfer: override destination account ID' })
  @IsUUID()
  @IsOptional()
  toAccountId?: string;

  @ApiPropertyOptional({ description: 'Gift: override the person' })
  @IsUUID()
  @IsOptional()
  personId?: string;

  @ApiPropertyOptional({ description: 'Gift: override the direction' })
  @IsBoolean()
  @IsOptional()
  received?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsUUID()
  @IsOptional()
  fundId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsString()
  @IsOptional()
  categorySlug?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tagSlugs?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsUUID()
  @IsOptional()
  placeId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Leave out to follow the template setting' })
  @IsUUID()
  @IsOptional()
  collectionId?: string | null;

  @ApiPropertyOptional({ example: 'Special breakfast with client', description: 'Override note' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;
}
