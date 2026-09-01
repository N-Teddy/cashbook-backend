import { Controller, Get, NotFoundException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { AppEventsService } from '../../common/events/events.service';
import { APP_EVENTS } from '../../common/events/app-events';
import { Public } from '../../common/decorators/public.decorator';
import { AppConfigService } from '../../common/config/config.service';

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private dataSource: DataSource,
    private eventsService: AppEventsService,
    private configService: AppConfigService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Check system health and database connection' })
  async checkHealth() {
    const isDbConnected = this.dataSource.isInitialized;

    return {
      status: isDbConnected ? 'healthy' : 'unhealthy',
      database: isDbConnected ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: '1.0.0',
    };
  }


}
