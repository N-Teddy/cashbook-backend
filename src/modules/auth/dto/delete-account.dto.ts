import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class DeleteAccountDto {
  @ApiProperty({
    example: 'myPassword123',
    description: 'Current password. Required when the account has one.',
    required: false,
  })
  @IsString()
  @IsOptional()
  password?: string;
}
