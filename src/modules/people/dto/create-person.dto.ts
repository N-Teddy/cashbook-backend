import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';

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
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({ description: 'Relationship or role of the person', example: 'Colleague' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  relationship?: string;

  @ApiPropertyOptional({ description: 'Phone number', example: '+237 670 521 873' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({
    description: 'Additional notes or contact details',
    example: 'Met at tech conference 2025',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
