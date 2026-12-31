import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const DATABASE_URL =
  process.env.DATABASE_URL ??
  'postgresql://rentsafe:rentsafe_dev_change_me@localhost:5432/rentsafe_dev?schema=public';

describe('RentSafe database domain integration', () => {
  const adapter = new PrismaPg({ connectionString: DATABASE_URL });
  const prisma = new PrismaClient({ adapter });

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const tenantEmail = `tenant-${suffix}@example.test`;
  const landlordEmail = `landlord-${suffix}@example.test`;

  let tenantId: string;
  let landlordId: string;
  let propertyId: string;
  let applicationId: string;

  afterAll(async () => {
    // Cleanup in reverse dependency order (Respecting ON DELETE RESTRICT)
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
      .deleteMany({
        where: { email: { in: [tenantEmail, landlordEmail] } },
      })
      .catch(() => undefined);

    await prisma.$disconnect();
  });

  it('creates tenant and landlord users with distinct roles', async () => {
    const tenant = await prisma.user.create({
      data: {
        fullName: 'Test Tenant',
        email: tenantEmail,
        passwordHash: 'placeholder-hash-not-real',
        role: 'TENANT',
      },
    });
    const landlord = await prisma.user.create({
      data: {
        fullName: 'Test Landlord',
        email: landlordEmail,
        passwordHash: 'placeholder-hash-not-real',
        role: 'LANDLORD',
      },
    });

    tenantId = tenant.id;
    landlordId = landlord.id;

    expect(tenant.role).toBe('TENANT');
    expect(landlord.role).toBe('LANDLORD');
  });

  it('creates a landlord-owned property with Decimal rent round-trip', async () => {
    const property = await prisma.property.create({
      data: {
        ownerId: landlordId,
        title: 'Integration Test Apartment',
        description: 'Temporary record removed after test completion.',
        propertyType: 'APARTMENT',
        monthlyRent: '8500.50',
        city: 'Dire Dawa',
        area: 'Kefira',
        bedrooms: 2,
        bathrooms: 1,
        furnished: 'UNFURNISHED',
        status: 'DRAFT',
      },
    });

    propertyId = property.id;
    expect(property.monthlyRent.toFixed(2)).toBe('8500.50');
    expect(property.status).toBe('DRAFT');
  });

  it('creates ordered property images and rejects negative positions', async () => {
    await prisma.propertyImage.createMany({
      data: [
        { propertyId, storageKey: `test/${suffix}/img-0.jpg`, position: 0 },
        { propertyId, storageKey: `test/${suffix}/img-1.jpg`, position: 1 },
      ],
    });

    const images = await prisma.propertyImage.findMany({
      where: { propertyId },
      orderBy: { position: 'asc' },
    });
    expect(images.map((i) => i.position)).toEqual([0, 1]);

    await expect(
      prisma.propertyImage.create({
        data: { propertyId, storageKey: `test/${suffix}/bad.jpg`, position: -1 },
      }),
    ).rejects.toThrow();
  });

  it('enforces unique favorites and rejects invalid foreign keys', async () => {
    await prisma.favorite.create({
      data: { userId: tenantId, propertyId },
    });

    await expect(
      prisma.favorite.create({
        data: { userId: tenantId, propertyId },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.property.create({
        data: {
          ownerId: '00000000-0000-0000-0000-000000000000',
          title: 'Orphan Property',
          description: 'Must fail FK.',
          propertyType: 'ROOM',
          monthlyRent: '1000.00',
          area: 'Sabian',
          bedrooms: 1,
          bathrooms: 1,
        },
      }),
    ).rejects.toThrow();
  });

  it('enforces CHECK constraints for positive rent and non-negative bedrooms', async () => {
    await expect(
      prisma.property.create({
        data: {
          ownerId: landlordId,
          title: 'Zero Rent',
          description: 'Must fail CHECK.',
          propertyType: 'ROOM',
          monthlyRent: '0.00',
          area: 'Sabian',
          bedrooms: 1,
          bathrooms: 1,
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.property.create({
        data: {
          ownerId: landlordId,
          title: 'Negative Bedrooms',
          description: 'Must fail CHECK.',
          propertyType: 'ROOM',
          monthlyRent: '2500.00',
          area: 'Sabian',
          bedrooms: -1,
          bathrooms: 1,
        },
      }),
    ).rejects.toThrow();
  });

  it('creates a rental application, rejects duplicates, and restricts parent deletion', async () => {
    const application = await prisma.rentalApplication.create({
      data: {
        userId: tenantId,
        propertyId,
        status: 'PENDING',
        message: 'Interested in viewing.',
      },
    });
    applicationId = application.id;

    await expect(
      prisma.rentalApplication.create({
        data: { userId: tenantId, propertyId, status: 'PENDING' },
      }),
    ).rejects.toThrow();

    // ON DELETE RESTRICT protects rental application history
    await expect(
      prisma.property.delete({ where: { id: propertyId } }),
    ).rejects.toThrow();
    await expect(
      prisma.user.delete({ where: { id: tenantId } }),
    ).rejects.toThrow();
  });
});
