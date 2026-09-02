import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateContributionDto {
  @ApiProperty({ example: 25000, description: 'Contribution amount' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'XAF', description: 'Currency of the contribution' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  currency: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Registered contributor profile ID (if app user)',
  })
  @IsUUID()
  @IsOptional()
  contributorProfileId?: string;

  @ApiPropertyOptional({
    example: 'Uncle Bob',
    description: 'Temporary text name for non-registered contributor',
  })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  tempContributorName?: string;

  @ApiPropertyOptional({ example: 'Cash contribution at dinner', description: 'Optional note' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}
