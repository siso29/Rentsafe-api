import { Test, type TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;
  let service: HealthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    service = module.get<HealthService>(HealthService);
  });

  it('service returns ok status for rentsafe-api without internal details', () => {
    const result = service.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('rentsafe-api');
    expect(typeof result.timestamp).toBe('string');
    expect(Object.keys(result).sort()).toEqual(['service', 'status', 'timestamp']);
  });

  it('controller delegates health check to HealthService', () => {
    const result = controller.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('rentsafe-api');
  });
});
