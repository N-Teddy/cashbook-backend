import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class TransferFundBalanceDto {
  @ApiProperty({ description: 'Source logical fund ID' })
  @IsUUID()
  @IsNotEmpty()
  fromFundId: string;

  @ApiProperty({ description: 'Destination logical fund ID' })
  @IsUUID()
  @IsNotEmpty()
  toFundId: string;

  @ApiProperty({ description: 'Physical account ID where money currently leaves' })
  @IsUUID()
  @IsNotEmpty()
  fromAccountId: string;

  @ApiProperty({ description: 'Physical account ID where money enters/lands' })
  @IsUUID()
  @IsNotEmpty()
  toAccountId: string;

  @ApiProperty({ example: 10000, description: 'Amount to transfer' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ example: '2026-09-03T10:00:00Z', description: 'Transaction date' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiPropertyOptional({
    example: 'Reallocating travel fund to medical fund',
    description: 'Transaction description/notes',
  })
  @IsOptional()
  @IsString()
  description?: string;
}
