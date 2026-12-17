import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import { IsSupportedCurrency, IsValidCurrencyAmount } from '../../reference/decorators';

export class CreateTransactionSplitSourceDto {
  @ApiProperty({
    description: 'Funding Account ID (UUID)',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ description: 'Amount contributed by this funding account', example: 1000 })
  @IsNumber()
  @Min(0.01)
  amount: number;
}

export class CreateAttachmentDto {
  @ApiProperty({ description: 'Attachment file URL', example: 'https://example.com/receipt.pdf' })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @IsNotEmpty()
  fileUrl: string;

  @ApiPropertyOptional({
    description: 'Attachment type (e.g. image, pdf, receipt)',
    example: 'receipt',
  })
  @IsString()
  @IsOptional()
  type?: string;
}

export class CreateTransactionDto {
  @ApiProperty({
    enum: TransactionType,
    description: 'Transaction type',
    example: TransactionType.EXPENSE,
  })
  @IsEnum(TransactionType)
  @IsNotEmpty()
  type: TransactionType;

  @ApiProperty({ description: 'Transaction amount (strictly > 0)', example: 3000 })
  @IsNumber()
  @IsValidCurrencyAmount({ currencyField: 'currency' })
  amount: number;

  @ApiProperty({ description: 'Currency code (must match profile base currency)', example: 'XAF' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty()
  @IsSupportedCurrency()
  currency: string;

  @ApiProperty({
    description: 'Transaction date (ISO 8601 string)',
    example: '2026-09-02T12:00:00.000Z',
  })
  @IsDateString({ strict: true })
  @IsNotEmpty()
  date: string;

  @ApiPropertyOptional({ description: 'Description or notes', example: 'Grocery shopping' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'Primary Account ID (UUID)',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiPropertyOptional({
    description: 'Fund ID (UUID)',
    example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsUUID()
  @IsOptional()
  fundId?: string;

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

  @ApiPropertyOptional({ description: 'Category slug', example: 'food' })
  @IsString()
  @IsOptional()
  categorySlug?: string;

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

  @ApiPropertyOptional({
    description: 'Split payment funding sources',
    type: [CreateTransactionSplitSourceDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTransactionSplitSourceDto)
  @IsOptional()
  splitSources?: CreateTransactionSplitSourceDto[];

  @ApiPropertyOptional({ description: 'File attachments', type: [CreateAttachmentDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAttachmentDto)
  @IsOptional()
  attachments?: CreateAttachmentDto[];
}
