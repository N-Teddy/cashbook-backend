import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../common/config/config.module';
import { UploadService } from './services/upload.service';

@Module({
  imports: [AppConfigModule],
  providers: [UploadService],
  exports: [UploadService],
})
export class UploadModule {}
