import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { TagShareEntity } from '../../../database/entities/tag-share.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { ShareEntityDto } from '../dto/share-entity.dto';
import { TagSharingService } from '../services/tag-sharing.service';

@ApiTags('Tag Sharing')
@Controller('tags')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class TagSharingController {
  constructor(private readonly tagSharingService: TagSharingService) {}

  @Post(':slug/share')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Share custom tag by cloning into target profile spaces (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag cloned into target profile spaces.' })
  async share(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
    @Body() dto: ShareEntityDto,
  ): Promise<TagShareEntity[]> {
    return this.tagSharingService.share(user.id, ownerProfileId, slug, dto);
  }

  @Get(':slug/shares')
  @ApiOperation({ summary: 'List profiles this tag is shared with (Owner only)' })
  @ApiResponse({ status: 200, description: 'Tag share list.' })
  async getShares(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
  ): Promise<TagShareEntity[]> {
    return this.tagSharingService.getShares(user.id, ownerProfileId, slug);
  }
}
