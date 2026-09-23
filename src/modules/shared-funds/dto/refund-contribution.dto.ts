import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class RefundContributionDto {
  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Optional source physical account ID from which refund cash is drawn',
  })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({
    example: 'Donor requested refund due to event postponement',
    description: 'Refund reason/note',
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}
