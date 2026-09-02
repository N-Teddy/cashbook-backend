import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

export class PromoteContributorDto {
  @ApiProperty({ example: 'Uncle Bob', description: 'Temporary contributor name to promote' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  tempContributorName: string;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Target registered profile ID to link existing contributions to',
  })
  @IsUUID()
  contributorProfileId: string;
}
