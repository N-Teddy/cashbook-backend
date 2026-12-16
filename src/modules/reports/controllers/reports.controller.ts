import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { QueryReportsDto } from '../dto/query-reports.dto';
import { ReportsService } from '../services/reports.service';

@ApiTags('Reports')
@Controller('reports')
@ProfileScoped()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get multi-dimensional financial reports summary for date range' })
  @ApiResponse({ status: 200, description: 'Summary report generated successfully.' })
  async getSummaryReport(@ActiveProfile() profileId: string, @Query() query: QueryReportsDto) {
    return this.reportsService.getSummaryReport(profileId, query);
  }
}
