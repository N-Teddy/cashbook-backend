import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class DepositFundDto {
  @ApiProperty({ description: 'Physical account ID receiving the cash deposit' })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ example: 50000, description: 'Deposit amount' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ description: 'Optional contact/person ID associated with the deposit' })
  @IsOptional()
  @IsUUID()
  personId?: string;

  @ApiPropertyOptional({ description: 'Optional category slug for the deposit' })
  @IsOptional()
  @IsString()
  categorySlug?: string;

  @ApiPropertyOptional({ type: [String], description: 'Tag slugs' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagSlugs?: string[];

  @ApiPropertyOptional({ description: 'Place where the money moved (UUID)' })
  @IsOptional()
  @IsUUID()
  placeId?: string;

  @ApiPropertyOptional({ description: 'Collection the money belongs to (UUID); must be open' })
  @IsOptional()
  @IsUUID()
  collectionId?: string;

  @ApiPropertyOptional({ example: '2026-09-03T10:00:00Z', description: 'Deposit date' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiPropertyOptional({
    example: 'Monthly travel fund contribution',
    description: 'Deposit description',
  })
  @IsOptional()
  @IsString()
  description?: string;
}
