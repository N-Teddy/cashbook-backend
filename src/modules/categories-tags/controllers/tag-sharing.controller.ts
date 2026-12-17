import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { TagShareEntity } from '../../../database/entities/tag-share.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { ShareEntityDto } from '../dto/share-entity.dto';
import { TagSharingService } from '../services/tag-sharing.service';

@ApiTags('Tag Sharing')
@Controller('tags')
@ProfileScoped()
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
  ): Promise<OperationResult<TagShareEntity[]>> {
    return operationResult(
      await this.tagSharingService.share(user.id, ownerProfileId, slug, dto),
      SuccessCode.TAG_SHARING_UPDATED,
    );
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
