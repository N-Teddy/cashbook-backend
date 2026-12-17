import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { CategoryShareEntity } from '../../../database/entities/category-share.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { ShareEntityDto } from '../dto/share-entity.dto';
import { CategorySharingService } from '../services/category-sharing.service';

@ApiTags('Category Sharing')
@Controller('categories')
@ProfileScoped()
export class CategorySharingController {
  constructor(private readonly categorySharingService: CategorySharingService) {}

  @Post(':slug/share')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Share custom category by cloning into target profile spaces (Owner only)',
  })
  @ApiResponse({ status: 200, description: 'Category cloned into target profile spaces.' })
  async share(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
    @Body() dto: ShareEntityDto,
  ): Promise<OperationResult<CategoryShareEntity[]>> {
    return operationResult(
      await this.categorySharingService.share(user.id, ownerProfileId, slug, dto),
      SuccessCode.CATEGORY_SHARING_UPDATED,
    );
  }

  @Get(':slug/shares')
  @ApiOperation({ summary: 'List profiles this category is shared with (Owner only)' })
  @ApiResponse({ status: 200, description: 'Category share list.' })
  async getShares(
    @CurrentUser() user: UserEntity,
    @ActiveProfile() ownerProfileId: string,
    @Param('slug') slug: string,
  ): Promise<CategoryShareEntity[]> {
    return this.categorySharingService.getShares(user.id, ownerProfileId, slug);
  }
}
