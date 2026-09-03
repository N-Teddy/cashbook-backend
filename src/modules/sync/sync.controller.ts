import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../common/guards/profile-context.guard';
import { SyncPullDto, SyncPushDto } from './dto';
import { SyncService } from './sync.service';

@ApiTags('Sync')
@Controller('sync')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Post('push')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Push local changes to server within a transaction' })
  @ApiResponse({
    status: 200,
    description: 'Local changes successfully processed and synchronized.',
  })
  async push(@ActiveProfile() profileId: string, @Body() dto: SyncPushDto) {
    return this.syncService.push(profileId, dto);
  }

  @Post('pull')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pull server changes since timestamp' })
  @ApiResponse({ status: 200, description: 'Changes since timestamp successfully retrieved.' })
  async pull(@ActiveProfile() profileId: string, @Body() dto: SyncPullDto) {
    return this.syncService.pull(profileId, dto);
  }
}
