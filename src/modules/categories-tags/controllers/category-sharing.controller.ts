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
import { CategoryShareEntity } from '../../../database/entities/category-share.entity';
import { UserEntity } from '../../../database/entities/user.entity';
import { ShareEntityDto } from '../dto/share-entity.dto';
import { CategorySharingService } from '../services/category-sharing.service';

@ApiTags('Category Sharing')
@Controller('categories')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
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
  ): Promise<CategoryShareEntity[]> {
    return this.categorySharingService.share(user.id, ownerProfileId, slug, dto);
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
