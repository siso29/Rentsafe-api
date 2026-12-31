import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('AuthModule (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const email = `auth-e2e-${Date.now()}@example.test`;
  const password = 'strong-test-password-123';
  let accessToken = '';

  beforeAll(async () => {
    process.env.DATABASE_URL ??=
      'postgresql://rentsafe:rentsafe_dev_change_me@localhost:5432/rentsafe_dev?schema=public';
    process.env.JWT_SECRET ??=
      'test_only_jwt_secret_key_for_e2e_suite_minimum_32_chars';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } }).catch(() => undefined);
    await app.close();
  });

  it('rejects public ADMIN self-registration with 400', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Bad Admin',
        email: `admin-${Date.now()}@example.test`,
        password,
        role: 'ADMIN',
      })
      .expect(400);
  });

  it('registers a TENANT without returning passwordHash', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'E2E Tenant',
        email: email.toUpperCase(),
        password,
        role: 'TENANT',
      })
      .expect(201);

    expect(response.body.user.email).toBe(email);
    expect(response.body.user.role).toBe('TENANT');
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(typeof response.body.accessToken).toBe('string');
  });

  it('rejects duplicate registration with 409', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Duplicate Tenant',
        email,
        password,
        role: 'TENANT',
      })
      .expect(409);
  });

  it('rejects invalid password with generic 401', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);

    expect(response.body.message).toBe('Invalid email or password');
  });

  it('logs in and accesses /api/auth/me with Bearer token', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);

    accessToken = login.body.accessToken;
    expect(login.body.user.passwordHash).toBeUndefined();

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(me.body.email).toBe(email);
    expect(me.body.passwordHash).toBeUndefined();
  });

  it('rejects /api/auth/me without token with 401', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('acknowledges POST /api/auth/logout with 200', async () => {
    await request(app.getHttpServer()).post('/api/auth/logout').expect(200);
  });
});
