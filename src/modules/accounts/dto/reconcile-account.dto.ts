import { IsDateString, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ReconcileAccountDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  actualBalance: number;

  @IsOptional()
  @IsDateString()
  reconciliationDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
