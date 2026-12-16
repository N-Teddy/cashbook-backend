import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ActiveProfile } from '../../../common/decorators/active-profile.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ProfileContextGuard } from '../../../common/guards/profile-context.guard';
import { DashboardService } from '../services/dashboard.service';

@ApiTags('Dashboard')
@Controller('dashboard')
@UseGuards(JwtAuthGuard, ProfileContextGuard)
@ApiBearerAuth('JWT-auth')
@ApiHeader({ name: 'x-profile-id', description: 'Active Profile ID', required: true })
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Get dynamic financial dashboard metrics for active profile' })
  @ApiResponse({ status: 200, description: 'Dashboard metrics computed successfully.' })
  async getSummary(@ActiveProfile() profileId: string) {
    return this.dashboardService.getSummary(profileId);
  }
}
