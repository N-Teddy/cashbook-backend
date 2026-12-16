import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { QueryReportsDto } from '../dto/query-reports.dto';
import { ReportsService } from '../services/reports.service';

@ApiTags('Reports')
@Controller('reports')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get multi-dimensional financial reports summary for date range' })
  @ApiResponse({ status: 200, description: 'Summary report generated successfully.' })
  async getSummaryReport(@ActiveProfile() profileId: string, @Query() query: QueryReportsDto) {
    return this.reportsService.getSummaryReport(profileId, query);
  }
}
