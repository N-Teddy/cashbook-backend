import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { AppConfigService } from '../../../common/config/config.service';

export interface UploadResult {
  url: string;
  publicId: string;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/** Leading bytes of each allowed type: the client's mimetype is not trusted on its own. */
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) =>
    b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': (b) => b.subarray(0, 4).toString('latin1') === 'GIF8',
  'image/webp': (b) =>
    b.subarray(0, 4).toString('latin1') === 'RIFF' &&
    b.subarray(8, 12).toString('latin1') === 'WEBP',
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  'application/msword': (b) => b.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])),
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': (b) =>
    b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])),
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024; // 10MB

@Injectable()
export class UploadService implements OnModuleInit {
  private readonly logger = new Logger(UploadService.name);

  constructor(private readonly configService: AppConfigService) {}

  onModuleInit() {
    cloudinary.config({
      cloud_name: this.configService.cloudinaryCloudName,
      api_key: this.configService.cloudinaryApiKey,
      api_secret: this.configService.cloudinaryApiSecret,
    });
    this.logger.log('Cloudinary SDK configured successfully');
  }

  async uploadFile(
    file: Express.Multer.File,
    folder = 'cashbook',
    imagesOnly = false,
  ): Promise<UploadResult> {
    if (!file?.buffer) {
      throw new BadRequestException('No file provided for upload');
    }

    const { mimetype, size } = file;

    const isImage = ALLOWED_IMAGE_TYPES.includes(mimetype);
    const isDocument = ALLOWED_DOCUMENT_TYPES.includes(mimetype);

    if (imagesOnly && !isImage) {
      throw new BadRequestException(
        `Unsupported file type: ${mimetype}. Allowed types: images (JPEG, PNG, WebP, GIF).`,
      );
    }
    if (!isImage && !isDocument) {
      throw new BadRequestException(
        `Unsupported file type: ${mimetype}. Allowed types: images (JPEG, PNG, WebP, GIF) and documents (PDF, DOC, DOCX).`,
      );
    }
    if (!MAGIC[mimetype](file.buffer)) {
      throw new BadRequestException(`File content does not match its declared type (${mimetype}).`);
    }

    if (isImage && size > MAX_IMAGE_SIZE) {
      throw new BadRequestException(
        `Image size exceeds maximum allowed limit of 5MB (Received: ${(size / (1024 * 1024)).toFixed(2)}MB)`,
      );
    }

    if (isDocument && size > MAX_DOCUMENT_SIZE) {
      throw new BadRequestException(
        `Document size exceeds maximum allowed limit of 10MB (Received: ${(size / (1024 * 1024)).toFixed(2)}MB)`,
      );
    }

    const resourceType = isImage ? 'image' : 'raw';

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: resourceType,
        },
        (error, result: UploadApiResponse) => {
          if (error) {
            this.logger.error(`Cloudinary upload failed: ${error.message}`, error.stack);
            return reject(new InternalServerErrorException(`File upload failed: ${error.message}`));
          }
          if (!result) {
            return reject(
              new InternalServerErrorException('Cloudinary upload returned empty response'),
            );
          }

          resolve({
            url: result.secure_url,
            publicId: result.public_id,
          });
        },
      );

      uploadStream.end(file.buffer);
    });
  }

  async deleteFile(publicId: string, resourceType: 'image' | 'raw' = 'image'): Promise<boolean> {
    if (!publicId) return false;
    try {
      const result = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
      return result.result === 'ok';
    } catch (error) {
      this.logger.error(
        `Failed to delete file with publicId ${publicId}: ${(error as Error).message}`,
      );
      return false;
    }
  }
}
