import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { AppEventsService } from '../../common/events/events.service';
import { APP_EVENTS } from '../../common/events/app-events';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private dataSource: DataSource,
    private eventsService: AppEventsService,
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

  @Get('test-event')
  @ApiOperation({ summary: 'Emit test domain event' })
  async testEvent() {
    this.eventsService.emit(APP_EVENTS.AUDIT_LOG, {
      action: 'HEALTH_CHECK_TEST',
      resource: 'SYSTEM',
      details: { message: 'Domain event wildcard listener execution test' },
      timestamp: new Date(),
    });

    return {
      eventEmitted: true,
      eventName: APP_EVENTS.AUDIT_LOG,
      message: 'Test domain event emitted successfully.',
    };
  }
}
