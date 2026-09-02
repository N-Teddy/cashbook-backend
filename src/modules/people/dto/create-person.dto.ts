import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreatePersonDto {
  @ApiProperty({ description: 'Full name of the person', example: 'Jane Doe' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    description: 'URL or path to person avatar image',
    example: 'https://example.com/avatars/jane.png',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({ description: 'Relationship or role of the person', example: 'Colleague' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  relationship?: string;

  @ApiPropertyOptional({
    description: 'Additional notes or contact details',
    example: 'Met at tech conference 2025',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
