import { Injectable } from '@nestjs/common';

export interface HealthResponse {
  status: 'ok';
  service: 'rentsafe-api';
  timestamp: string;
}

@Injectable()
export class HealthService {
  check(): HealthResponse {
    return {
      status: 'ok',
      service: 'rentsafe-api',
      timestamp: new Date().toISOString(),
    };
  }
}
