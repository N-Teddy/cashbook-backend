import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { PromoteContributorDto } from '../dto/promote-contributor.dto';
import { UpdateContributorNameDto } from '../dto/update-contributor-name.dto';
import { SharedFundContributorsService } from '../services/shared-fund-contributors.service';

@ApiTags('Shared Fund Contributors')
@ApiBearerAuth('JWT-auth')
@ApiHeader({
  name: 'x-profile-id',
  description: 'Active profile context ID',
  required: true,
})
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@Controller('shared-funds')
export class SharedFundContributorsController {
  constructor(private readonly sharedFundContributorsService: SharedFundContributorsService) {}

  @Patch(':id/contributor-name')
  @ApiOperation({
    summary: 'Update display name for all temporary contribution records under a given name',
  })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Temporary contributor name updated across history' })
  async updateContributorName(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContributorNameDto,
  ): Promise<{ message: string; updatedCount: number }> {
    return this.sharedFundContributorsService.updateContributorName(profileId, id, dto);
  }

  @Post(':id/promote-contributor')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Promote temporary contributor to registered profile user' })
  @ApiParam({ name: 'id', description: 'Shared Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Contributor promoted successfully' })
  async promoteContributor(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PromoteContributorDto,
  ): Promise<{ message: string; promotedCount: number }> {
    return this.sharedFundContributorsService.promoteContributor(profileId, id, dto);
  }
}
