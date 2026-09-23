import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class PromoteContributorDto {
  @ApiProperty({ example: 'Uncle Bob', description: 'Temporary contributor name to promote' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  tempContributorName: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Target contact person ID from people book',
  })
  @IsUUID()
  @IsOptional()
  personId?: string;

  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Target registered profile ID to link existing contributions to',
  })
  @IsUUID()
  @IsOptional()
  contributorProfileId?: string;
}
