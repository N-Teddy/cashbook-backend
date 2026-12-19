import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsDate, IsOptional, IsUUID } from 'class-validator';

/** Entries to add to, or take out of, a collection. Their amounts and accounts do not change. */
export class CollectionEntriesDto {
  @ApiProperty({ type: [String], description: 'Transaction IDs (UUID)' })
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  transactionIds: string[];
}

export class FocusCollectionDto {
  @ApiPropertyOptional({
    description: 'When Focus Mode ends on its own (ISO date); none keeps it on until turned off',
    example: '2026-12-31T23:59:59.000Z',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  until?: Date;
}
