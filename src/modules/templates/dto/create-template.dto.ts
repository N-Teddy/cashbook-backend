import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { TransactionType } from '../../../common/enums/transaction-type.enum';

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
}
