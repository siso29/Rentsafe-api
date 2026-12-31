import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('PropertiesModule (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const stamp = Date.now();
  const landlordEmail = `prop-landlord-${stamp}@example.test`;
  const otherLandlordEmail = `prop-other-${stamp}@example.test`;
  const tenantEmail = `prop-tenant-${stamp}@example.test`;
  const password = 'strong-test-password-123';

  let landlordToken = '';
  let otherLandlordToken = '';
  let tenantToken = '';
  let propertyId = '';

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
    otherLandlordToken = await register(otherLandlordEmail, 'LANDLORD');
    tenantToken = await register(tenantEmail, 'TENANT');
  });

  afterAll(async () => {
    if (propertyId) {
      await prisma.property.delete({ where: { id: propertyId } }).catch(() => undefined);
    }
    await prisma.user
      .deleteMany({
        where: { email: { in: [landlordEmail, otherLandlordEmail, tenantEmail] } },
      })
      .catch(() => undefined);
    await app.close();
  });

  it('forbids TENANT from creating a property (403)', async () => {
    await request(app.getHttpServer())
      .post('/api/properties')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        title: 'Tenant Attempt',
        description: 'Should be rejected by RolesGuard.',
        propertyType: 'ROOM',
        monthlyRent: 3000,
        area: 'Sabian',
        bedrooms: 1,
        bathrooms: 1,
      })
      .expect(403);
  });

  it('allows LANDLORD to create a DRAFT property hidden from public list', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/properties')
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Unit 07F Test Apartment',
        description: 'Clean E2E property record created and removed automatically.',
        propertyType: 'APARTMENT',
        monthlyRent: 8500,
        area: 'Kefira',
        bedrooms: 2,
        bathrooms: 1,
      })
      .expect(201);

    propertyId = created.body.id;
    expect(created.body.status).toBe('DRAFT');

    await request(app.getHttpServer())
      .get(`/api/properties/${propertyId}`)
      .expect(404);
  });

  it('forbids another landlord from updating or deleting the property (403)', async () => {
    await request(app.getHttpServer())
      .patch(`/api/properties/${propertyId}`)
      .set('Authorization', `Bearer ${otherLandlordToken}`)
      .send({ status: 'AVAILABLE' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/properties/${propertyId}`)
      .set('Authorization', `Bearer ${otherLandlordToken}`)
      .expect(403);
  });

  it('publishes property as AVAILABLE and returns it in public search', async () => {
    await request(app.getHttpServer())
      .patch(`/api/properties/${propertyId}`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'AVAILABLE' })
      .expect(200);

    const list = await request(app.getHttpServer())
      .get('/api/properties?search=Unit%2007F&propertyType=APARTMENT&minPrice=5000&maxPrice=10000')
      .expect(200);

    expect(list.body.meta.total).toBe(1);
    expect(list.body.data[0].id).toBe(propertyId);
  });

  it('allows owner to delete the property (204)', async () => {
    await request(app.getHttpServer())
      .delete(`/api/properties/${propertyId}`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .expect(204);

    propertyId = '';
  });
});
