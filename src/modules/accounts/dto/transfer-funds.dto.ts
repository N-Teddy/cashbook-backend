import { ApiProperty } from '@nestjs/swagger';
import {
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

  @ApiProperty({ required: false, description: 'ISO date, defaults to now' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
