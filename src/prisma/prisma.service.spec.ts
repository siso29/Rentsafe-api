import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  const originalUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalUrl;
    }
  });

  it('throws a clear error if DATABASE_URL is missing', () => {
    delete process.env.DATABASE_URL;
    expect(() => new PrismaService()).toThrow(/DATABASE_URL/);
  });

  it('instantiates cleanly when DATABASE_URL is provided', () => {
    process.env.DATABASE_URL =
      'postgresql://rentsafe:rentsafe_dev_change_me@localhost:5432/rentsafe_dev?schema=public';
    const service = new PrismaService();
    expect(typeof service.$connect).toBe('function');
    expect(typeof service.$disconnect).toBe('function');
  });
});
