import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class RecordWithdrawalDto {
  @ApiProperty({ example: 50000, description: 'Withdrawal amount' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'XAF', description: 'Currency of withdrawal' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  currency: string;

  @ApiPropertyOptional({ example: 'Hotel deposit payment', description: 'Withdrawal note/purpose' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}
