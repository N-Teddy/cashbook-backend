import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class WriteOffDebtDto {
  @ApiPropertyOptional({
    description:
      "Amount of debt to write off (strictly > 0). If omitted, the contact's total outstanding net debt will be written off.",
    example: 2500,
  })
  @IsNumber()
  @Min(0.01)
  @IsOptional()
  amount?: number;

  @ApiProperty({
    description: 'Explanation or rationale for forgiving/writing off the debt',
    example: 'Debtor unable to repay, agreed on debt forgiveness',
  })
  @IsString()
  @IsNotEmpty()
  notes: string;

  @ApiPropertyOptional({
    description: 'Transaction date (ISO 8601 string, defaults to current time)',
    example: '2026-09-03T12:00:00.000Z',
  })
  @IsDateString({ strict: true })
  @IsOptional()
  date?: string;
}
