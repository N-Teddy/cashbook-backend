import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class TransferFundsDto {
  @ApiProperty({ description: 'Source account id' })
  @IsUUID()
  @IsNotEmpty()
  fromAccountId: string;

  @ApiProperty({ description: 'Destination account id' })
  @IsUUID()
  @IsNotEmpty()
  toAccountId: string;

  @ApiProperty({ example: 5000, description: 'Amount to move (> 0, within currency precision)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiProperty({
    required: false,
    example: 150,
    description: 'Fee charged on the source account, recorded as a separate expense',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  fee?: number;

  @ApiProperty({ required: false, description: 'ISO date, defaults to now' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    required: false,
    type: [String],
    description: 'Tags of the transfer, kept on its outgoing entry like the place and collection',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagSlugs?: string[];

  @ApiProperty({ required: false, description: 'Where it was made' })
  @IsOptional()
  @IsUUID()
  placeId?: string;

  @ApiProperty({ required: false, description: 'Open collection it belongs to' })
  @IsOptional()
  @IsUUID()
  collectionId?: string;
}
