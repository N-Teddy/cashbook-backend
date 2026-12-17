import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ReconcileAccountDto {
  @ApiProperty({ example: 12000, description: 'Real balance counted on the account' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  actualBalance: number;

  @ApiProperty({ required: false, description: 'ISO date, defaults to now' })
  @IsOptional()
  @IsDateString({ strict: true })
  reconciliationDate?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
