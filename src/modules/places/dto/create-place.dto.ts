import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';
import { PlaceType } from '../../../common/enums/place-type.enum';

export class CreatePlaceDto {
  @ApiProperty({ description: 'Name of the place', example: 'Supermarket Mall' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    description: 'Category/type of place',
    enum: PlaceType,
    default: PlaceType.CUSTOM,
  })
  @IsOptional()
  @IsEnum(PlaceType)
  type?: PlaceType;

  @ApiPropertyOptional({ description: 'Detailed description or address notes' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'URL or path to place image' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({ description: 'Color tag associated with place', example: '#4CAF50' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  color?: string;
}
