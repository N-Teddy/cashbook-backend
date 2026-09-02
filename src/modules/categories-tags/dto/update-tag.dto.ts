import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class UpdateTagDto {
  @ApiProperty({ example: 'vacation-trip', description: 'Updated tag display name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
