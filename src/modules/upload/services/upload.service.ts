import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { AppConfigService } from '../../../common/config/config.service';
import { ErrorCode } from '../../../common/constants/error-codes';
import { AppException, BadRequestAppException } from '../../../common/exceptions/app.exception';
import { storedFileRef } from '../stored-file';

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
      throw new BadRequestAppException(ErrorCode.UPLOAD_FILE_MISSING);
    }

    const { mimetype, size } = file;

    const isImage = ALLOWED_IMAGE_TYPES.includes(mimetype);
    const isDocument = ALLOWED_DOCUMENT_TYPES.includes(mimetype);

    if (imagesOnly && !isImage) {
      throw new BadRequestAppException(ErrorCode.UPLOAD_IMAGE_TYPE_UNSUPPORTED, undefined, {
        mimetype,
      });
    }
    if (!isImage && !isDocument) {
      throw new BadRequestAppException(ErrorCode.UPLOAD_FILE_TYPE_UNSUPPORTED, undefined, {
        mimetype,
      });
    }
    if (!MAGIC[mimetype](file.buffer)) {
      throw new BadRequestAppException(ErrorCode.UPLOAD_FILE_CONTENT_MISMATCH, undefined, {
        mimetype,
      });
    }

    if (isImage && size > MAX_IMAGE_SIZE) {
      throw new BadRequestAppException(ErrorCode.UPLOAD_IMAGE_TOO_LARGE, undefined, { size });
    }

    if (isDocument && size > MAX_DOCUMENT_SIZE) {
      throw new BadRequestAppException(ErrorCode.UPLOAD_DOCUMENT_TOO_LARGE, undefined, { size });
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
            return reject(
              new AppException(ErrorCode.UPLOAD_FAILED, {
                status: HttpStatus.INTERNAL_SERVER_ERROR,
                cause: error,
              }),
            );
          }
          if (!result) {
            return reject(
              new AppException(ErrorCode.UPLOAD_FAILED, HttpStatus.INTERNAL_SERVER_ERROR),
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

  /** Removes the files behind stored URLs, one by one. A failure is logged and the rest go on. */
  async deleteByUrls(urls: (string | null | undefined)[]): Promise<void> {
    for (const url of new Set(urls)) {
      const ref = storedFileRef(url);
      // A client can store any URL: only files in our own cloud are ours to delete.
      if (!ref || ref.cloud !== this.configService.cloudinaryCloudName) continue;
      await this.deleteFile(ref.publicId, ref.resourceType);
    }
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
