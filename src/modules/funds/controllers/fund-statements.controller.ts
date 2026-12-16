import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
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
import { FundStatementService } from '../services/fund-statement.service';
import { FundsService } from '../services/funds.service';

@ApiTags('Fund Statements')
@Controller('funds')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class FundStatementsController {
  constructor(
    private readonly fundsService: FundsService,
    private readonly fundStatementService: FundStatementService,
  ) {}

  @ApiOperation({ summary: 'Get fund statement and physical account allocation breakdown' })
  @Get(':id/statement')
  async getStatement(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.fundStatementService.getFundStatement(profileId, id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get(':id/breakdown')
  @ApiOperation({ summary: 'Get physical account breakdown for a logical fund' })
  @ApiParam({ name: 'id', description: 'Logical Fund UUID', type: 'string' })
  @ApiResponse({ status: 200, description: 'Physical account distribution breakdown.' })
  async getPhysicalAccountBreakdown(
    @ActiveProfile() profileId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{
    fundId: string;
    totalAllocated: number;
    accountBreakdown: Array<{ accountId: string; accountName: string; allocatedAmount: number }>;
  }> {
    return this.fundsService.getPhysicalAccountBreakdown(profileId, id);
  }
}
