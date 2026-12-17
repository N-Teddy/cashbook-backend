import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SuccessCode } from '../../../common/constants/success-codes';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { OperationResult, operationResult } from '../../../common/interfaces/operation-result';
import { PromoteContributorDto } from '../dto/promote-contributor.dto';
import { UpdateContributorNameDto } from '../dto/update-contributor-name.dto';
import { SharedFundContributorsService } from '../services/shared-fund-contributors.service';

@ApiTags('Shared Fund Contributors')
@Controller('shared-funds')
@ProfileScoped()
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
  ): Promise<OperationResult<{ updatedCount: number }>> {
    return operationResult(
      await this.sharedFundContributorsService.updateContributorName(profileId, id, dto),
      SuccessCode.SHARED_FUND_CONTRIBUTOR_RENAMED,
    );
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
  ): Promise<OperationResult<{ promotedCount: number }>> {
    return operationResult(
      await this.sharedFundContributorsService.promoteContributor(profileId, id, dto),
      SuccessCode.SHARED_FUND_CONTRIBUTOR_PROMOTED,
    );
  }
}
