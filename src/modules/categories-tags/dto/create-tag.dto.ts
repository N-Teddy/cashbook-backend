import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateTagDto {
  @ApiProperty({ example: 'vacation', description: 'Tag display name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
