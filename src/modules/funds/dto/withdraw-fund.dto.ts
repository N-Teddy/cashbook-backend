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

export class WithdrawFundDto {
  @ApiProperty({ description: 'Physical account ID cash is drawn from' })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ example: 15000, description: 'Withdrawal/expense amount' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ description: 'Optional contact/vendor ID associated with the withdrawal' })
  @IsOptional()
  @IsUUID()
  personId?: string;

  @ApiPropertyOptional({ description: 'Optional category slug for the withdrawal' })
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

  @ApiPropertyOptional({ example: '2026-09-03T10:00:00Z', description: 'Withdrawal date' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiPropertyOptional({
    example: 'Bought train ticket from Travel Fund',
    description: 'Withdrawal description',
  })
  @IsOptional()
  @IsString()
  description?: string;
}
