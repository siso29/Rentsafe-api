import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Favorites & Applications (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const stamp = Date.now();
  const landlordEmail = `app-landlord-${stamp}@example.test`;
  const tenantEmail = `app-tenant-${stamp}@example.test`;
  const password = 'strong-test-password-123';

  let landlordToken = '';
  let tenantToken = '';
  let propertyId = '';
  let applicationId = '';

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

    const register = async (email: string, role: 'TENANT' | 'LANDLORD') => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ fullName: `Test ${role}`, email, password, role })
        .expect(201);
      return res.body.accessToken as string;
    };

    landlordToken = await register(landlordEmail, 'LANDLORD');
    tenantToken = await register(tenantEmail, 'TENANT');

    const created = await request(app.getHttpServer())
      .post('/api/properties')
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Unit 07G Test Residence',
        description: 'Temporary E2E listing for favorites and applications.',
        propertyType: 'HOUSE',
        monthlyRent: 12000,
        area: 'Sabian',
        bedrooms: 3,
        bathrooms: 2,
      })
      .expect(201);

    propertyId = created.body.id;

    await request(app.getHttpServer())
      .patch(`/api/properties/${propertyId}`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'AVAILABLE' })
      .expect(200);
  });

  afterAll(async () => {
    if (applicationId) {
      await prisma.rentalApplication
        .delete({ where: { id: applicationId } })
        .catch(() => undefined);
    }
    if (propertyId) {
      await prisma.property
        .delete({ where: { id: propertyId } })
        .catch(() => undefined);
    }
    await prisma.user
      .deleteMany({ where: { email: { in: [landlordEmail, tenantEmail] } } })
      .catch(() => undefined);
    await app.close();
  });

  it('tenant saves, lists, and removes a favorite', async () => {
    await request(app.getHttpServer())
      .post(`/api/favorites/${propertyId}`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .expect(201);

    const list = await request(app.getHttpServer())
      .get('/api/favorites')
      .set('Authorization', `Bearer ${tenantToken}`)
      .expect(200);
    expect(list.body).toHaveLength(1);

    await request(app.getHttpServer())
      .delete(`/api/favorites/${propertyId}`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .expect(204);
  });

  it('tenant submits an application and duplicate is rejected (409)', async () => {
    const created = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/applications`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ message: 'Interested in viewing this week.' })
      .expect(201);

    applicationId = created.body.id;
    expect(created.body.status).toBe('PENDING');

    await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/applications`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ message: 'Duplicate' })
      .expect(409);
  });

  it('landlord accepts application once and second transition returns 409', async () => {
    const updated = await request(app.getHttpServer())
      .patch(`/api/landlord/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'ACCEPTED' })
      .expect(200);

    expect(updated.body.status).toBe('ACCEPTED');

    await request(app.getHttpServer())
      .patch(`/api/landlord/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'REJECTED' })
      .expect(409);
  });
});
