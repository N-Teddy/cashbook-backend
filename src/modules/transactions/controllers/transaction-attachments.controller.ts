import {
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { AttachmentEntity } from '../../../database/entities/attachment.entity';
import { TransactionMetadataService } from '../services/transaction-metadata.service';

@ApiTags('Transaction Attachments')
@Controller('transactions')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class TransactionAttachmentsController {
  constructor(private readonly transactionMetadataService: TransactionMetadataService) {}

  @Post(':id/attachments')
  @ApiOperation({ summary: 'Upload an attachment for a transaction' })
  @ApiParam({ name: 'id', description: 'Transaction UUID', type: 'string' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File to upload (image or document, max 10MB)',
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Attachment uploaded successfully.' })
  @UseInterceptors(FileInterceptor('file'))
  async uploadAttachment(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<AttachmentEntity> {
    return this.transactionMetadataService.uploadAttachment(profileId, id, file);
  }
}
