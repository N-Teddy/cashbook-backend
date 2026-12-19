import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateTagDto {
  @ApiProperty({ example: 'vacation', description: 'Tag display name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: '#3577BE', required: false, description: 'Hex color string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;
}
