import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { SharedEntryLabelsDto } from './shared-entry-labels.dto';

/** Refund part or all of what one contributor has put in and not yet been refunded. */
export class RefundContributorDto extends SharedEntryLabelsDto {
  @ApiProperty({ example: 25000, description: 'Amount to refund (strictly > 0)' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ description: 'Contributor: contact person ID' })
  @IsUUID()
  @IsOptional()
  personId?: string;

  @ApiPropertyOptional({ description: 'Contributor: registered profile ID' })
  @IsUUID()
  @IsOptional()
  contributorProfileId?: string;

  @ApiPropertyOptional({ example: 'Thomas M.', description: 'Contributor: a name only' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  tempContributorName?: string;

  @ApiPropertyOptional({ description: 'Account the refund is paid from' })
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiPropertyOptional({ example: 'Change of plans', description: 'Refund note' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}
