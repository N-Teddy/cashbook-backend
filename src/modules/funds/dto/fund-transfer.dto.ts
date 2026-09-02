import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class FundTransferDto {
  @ApiProperty({
    example: 'b0a79d8e-1234-5678-90ab-cdef12345678',
    description: 'Destination logical fund ID',
  })
  @IsUUID()
  @IsNotEmpty()
  targetFundId: string;

  @ApiProperty({ example: 25000, description: 'Amount to reallocate between logical funds' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({
    example: 'Reallocating unused travel budget to emergency fund',
    description: 'Reason for purpose transfer',
  })
  @IsString()
  @IsOptional()
  notes?: string;
}
