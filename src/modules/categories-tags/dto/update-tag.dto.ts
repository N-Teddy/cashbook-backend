import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsOptionalNotNull } from '../../../common/decorators/is-optional-not-null.decorator';

export class UpdateTagDto {
  @ApiProperty({
    example: 'vacation-trip',
    required: false,
    description: 'Updated tag display name',
  })
  @IsString()
  @IsOptionalNotNull()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiProperty({ example: '#3577BE', required: false, description: 'Hex color string' })
  @IsString()
  @IsOptional()
  @MaxLength(30)
  color?: string;
}
