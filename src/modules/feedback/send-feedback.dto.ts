import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export const FEEDBACK_KINDS = ['idea', 'improvement'] as const;

export class SendFeedbackDto {
  @ApiProperty({ enum: FEEDBACK_KINDS, example: 'idea' })
  @IsIn(FEEDBACK_KINDS)
  kind: (typeof FEEDBACK_KINDS)[number];

  @ApiProperty({ example: 'I would like to export my reports as a PDF.', maxLength: 1000 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  message: string;

  @ApiProperty({ example: true, description: 'Whether support may answer by email' })
  @IsBoolean()
  canReply: boolean;
}
