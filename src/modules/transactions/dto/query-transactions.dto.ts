import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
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

  @ApiPropertyOptional({ enum: TransactionType, description: 'Filter by Transaction Type' })
  @IsEnum(TransactionType)
  @IsOptional()
  type?: TransactionType;

  @ApiPropertyOptional({ description: 'Filter transactions on or after this ISO date' })
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Filter transactions on or before this ISO date' })
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Filter by reversal status' })
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  isReversed?: boolean;

  @ApiPropertyOptional({ description: 'Include archived transactions' })
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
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
