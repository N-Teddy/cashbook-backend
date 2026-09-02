import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class UpdateContributorNameDto {
  @ApiProperty({
    example: 'Uncle Bob',
    description: 'Existing temporary contributor name to replace',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  oldTempName: string;

  @ApiProperty({ example: 'Robert Smith', description: 'New temporary contributor name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  newTempName: string;
}
