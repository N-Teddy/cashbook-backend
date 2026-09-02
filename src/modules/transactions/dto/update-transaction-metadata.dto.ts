import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateTransactionMetadataDto {
  @ApiPropertyOptional({ description: 'Description or notes', example: 'Updated grocery notes' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Category slug', example: 'supermarket' })
  @IsString()
  @IsOptional()
  categorySlug?: string;

  @ApiPropertyOptional({
    description: 'Collection ID (UUID)',
    example: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsOptional()
  collectionId?: string;

  @ApiPropertyOptional({
    description: 'Place ID (UUID)',
    example: 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsOptional()
  placeId?: string;

  @ApiPropertyOptional({
    description: 'Fund ID (UUID)',
    example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsOptional()
  fundId?: string;

  @ApiPropertyOptional({ description: 'Associated Person IDs (UUIDs)', type: [String] })
  @IsArray()
  @IsUUID('all', { each: true })
  @IsOptional()
  personIds?: string[];

  @ApiPropertyOptional({ description: 'Associated Tag slugs', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tagSlugs?: string[];
}
