import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { ProfileScoped } from '../../../common/decorators/profile-scoped.decorator';
import { DashboardService } from '../services/dashboard.service';

@ApiTags('Dashboard')
@Controller('dashboard')
@ProfileScoped()
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Get dynamic financial dashboard metrics for active profile' })
  @ApiResponse({ status: 200, description: 'Dashboard metrics computed successfully.' })
  async getSummary(@ActiveProfile() profileId: string) {
    return this.dashboardService.getSummary(profileId);
  }
}
