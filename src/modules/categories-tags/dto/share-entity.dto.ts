import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsUUID } from 'class-validator';

export class ShareEntityDto {
  @ApiProperty({
    example: ['d290f1ee-6c54-4b01-90e6-d701748f0851'],
    description: 'List of target profile IDs to share this item with',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  targetProfileIds: string[];
}
