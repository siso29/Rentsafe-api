import { PropertyType } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service.js';
import { RecommendationsService } from './recommendations.service.js';

describe('RecommendationsService', () => {
  const service = new RecommendationsService({} as PrismaService);

  it('scores a perfect match at 100 with clear human-readable reasons', () => {
    const result = service.scoreProperty(
      {
        id: 'p1',
        monthlyRent: 8500,
        city: 'Dire Dawa',
        area: 'Sabian',
        propertyType: PropertyType.APARTMENT,
        bedrooms: 2,
        createdAt: new Date(),
      },
      {
        budget: 9000,
        preferredArea: 'Sabian',
        propertyType: PropertyType.APARTMENT,
        minBedrooms: 2,
      },
    );

    expect(result.score).toBe(100);
    expect(result.breakdown).toEqual({
      budget: 100,
      location: 100,
      propertyType: 100,
      bedrooms: 100,
    });
    expect(result.reasons).toHaveLength(4);
  });

  it('scores neutral 50 when no preferences are supplied', () => {
    const result = service.scoreProperty(
      {
        id: 'p2',
        monthlyRent: 12000,
        city: 'Dire Dawa',
        area: 'Kefira',
        propertyType: PropertyType.HOUSE,
        bedrooms: 3,
        createdAt: new Date(),
      },
      {},
    );

    expect(result.score).toBe(50);
    expect(result.reasons[0]).toContain('Available listing');
  });

  it('penalizes properties far above budget and wrong type', () => {
    const result = service.scoreProperty(
      {
        id: 'p3',
        monthlyRent: 20000,
        city: 'Dire Dawa',
        area: 'Magala',
        propertyType: PropertyType.HOUSE,
        bedrooms: 1,
        createdAt: new Date(),
      },
      {
        budget: 8000,
        preferredArea: 'Sabian',
        propertyType: PropertyType.APARTMENT,
        minBedrooms: 2,
      },
    );

    expect(result.score).toBeLessThan(25);
    expect(result.breakdown.budget).toBe(0);
    expect(result.breakdown.propertyType).toBe(0);
  });
});
