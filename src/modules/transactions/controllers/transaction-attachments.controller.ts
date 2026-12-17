import {
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { AttachmentEntity } from '../../../database/entities/attachment.entity';
import { TransactionMetadataService } from '../services/transaction-metadata.service';

@ApiTags('Transaction Attachments')
@Controller('transactions')
@ProfileScoped()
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
  ): Promise<OperationResult<AttachmentEntity>> {
    return operationResult(
      await this.transactionMetadataService.uploadAttachment(profileId, id, file),
      SuccessCode.TRANSACTION_ATTACHMENT_UPLOADED,
    );
  }
}
