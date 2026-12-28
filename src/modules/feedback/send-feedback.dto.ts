import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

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

/** A failure the app caught on a phone. No user data: the message and stack of the error only. */
export class ReportCrashDto {
  @ApiProperty({ example: "undefined is not an object (evaluating 'a.b')", maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  message: string;

  @ApiProperty({ required: false, maxLength: 6000 })
  @IsOptional()
  @IsString()
  @MaxLength(6000)
  stack?: string;

  @ApiProperty({ example: 'screen', description: 'Where it was caught', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  where: string;

  @ApiProperty({
    example: '0.0.4 android 14',
    description: 'App version and system',
    maxLength: 100,
  })
  @IsString()
  @MaxLength(100)
  app: string;

  @ApiProperty({ example: true, description: 'Whether the app closed' })
  @IsBoolean()
  fatal: boolean;

  @ApiProperty({ required: false, example: '2026-12-28T10:00:00.000Z', maxLength: 40 })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  at?: string;
}
