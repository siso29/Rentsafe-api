import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

describe('RentSafe API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns 200 with ok status and service name', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(response.body).toEqual({
      status: 'ok',
      service: 'rentsafe-api',
      timestamp: expect.any(String),
    });
  });

  it('GET /api/nonexistent returns safe 404 without stack trace', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/nonexistent')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      error: 'Not Found',
      path: '/api/nonexistent',
    });
    expect(response.body.timestamp).toEqual(expect.any(String));
    expect(response.body.stack).toBeUndefined();
  });

  it('GET /api/docs-json exposes OpenAPI spec documenting /api/health', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    expect(response.body.info?.title).toBe('RentSafe API');
    expect(response.body.paths?.['/api/health']).toBeDefined();
  });
});
