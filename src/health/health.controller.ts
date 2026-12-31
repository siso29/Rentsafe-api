import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthService, type HealthResponse } from './health.service.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Application process health check (no database connected yet)' })
  @ApiOkResponse({
    description: 'Service is running.',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        service: { type: 'string', example: 'rentsafe-api' },
        timestamp: { type: 'string', format: 'date-time' },
      },
      required: ['status', 'service', 'timestamp'],
    },
  })
  check(): HealthResponse {
    return this.healthService.check();
  }
}
