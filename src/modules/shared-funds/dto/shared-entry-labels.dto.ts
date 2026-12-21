import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';

/** Category, tags, place and collection of an entry in a shared fund. On an update, null removes one. */
export class SharedEntryLabelsDto {
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Category slug' })
  @IsOptional()
  @IsString()
  categorySlug?: string | null;

  @ApiPropertyOptional({ type: [String], nullable: true, description: 'Tag slugs' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagSlugs?: string[] | null;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Place (UUID)' })
  @IsOptional()
  @IsUUID()
  placeId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Open collection (UUID)' })
  @IsOptional()
  @IsUUID()
  collectionId?: string | null;
}
