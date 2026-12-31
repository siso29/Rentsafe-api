import { Injectable } from '@nestjs/common';
import { PropertyStatus, type Prisma, type PropertyType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RecommendQueryDto } from './dto/recommend-query.dto.js';

export interface MatchBreakdown {
  budget: number;
  location: number;
  propertyType: number;
  bedrooms: number;
}

export interface PropertyRecommendation<T = unknown> {
  property: T;
  score: number;
  breakdown: MatchBreakdown;
  reasons: string[];
}

interface ScorableProperty {
  id: string;
  monthlyRent: Prisma.Decimal | number | string;
  city: string;
  area: string;
  propertyType: PropertyType;
  bedrooms: number;
  createdAt: Date;
}

@Injectable()
export class RecommendationsService {
  constructor(private readonly prisma: PrismaService) {}

  async recommend(query: RecommendQueryDto) {
    const limit = query.limit ?? 10;
    const where: Prisma.PropertyWhereInput = {
      status: PropertyStatus.AVAILABLE,
    };

    if (query.city?.trim()) {
      where.city = { equals: query.city.trim(), mode: 'insensitive' };
    }

    const candidates = await this.prisma.property.findMany({
      where,
      include: {
        images: { orderBy: { position: 'asc' } },
        owner: { select: { id: true, fullName: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    const scored = candidates.map((property) => this.scoreProperty(property, query));

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const rentA = Number(a.property.monthlyRent);
      const rentB = Number(b.property.monthlyRent);
      if (rentA !== rentB) return rentA - rentB;
      return a.property.id.localeCompare(b.property.id);
    });

    return {
      algorithm: 'deterministic-weighted-v1',
      weights: {
        budget: 0.35,
        location: 0.3,
        propertyType: 0.2,
        bedrooms: 0.15,
      },
      data: scored.slice(0, limit),
    };
  }

  scoreProperty<T extends ScorableProperty>(
    property: T,
    query: RecommendQueryDto,
  ): PropertyRecommendation<T> {
    const rent = Number(property.monthlyRent);
    const reasons: string[] = [];

    let budgetScore = 0.5;
    if (query.budget !== undefined) {
      if (rent <= query.budget) {
        budgetScore = 1;
        reasons.push(`Within your ${query.budget.toLocaleString('en-US')} ETB budget`);
      } else if (rent <= query.budget * 1.15) {
        budgetScore = Math.max(0, 1 - (rent - query.budget) / (query.budget * 0.15));
        reasons.push('Slightly above your target budget');
      } else {
        budgetScore = 0;
      }
    }

    let locationScore = 0.5;
    if (query.preferredArea?.trim()) {
      const target = query.preferredArea.trim().toLowerCase();
      if (property.area.toLowerCase() === target) {
        locationScore = 1;
        reasons.push(`Located in your preferred area (${property.area})`);
      } else if (property.area.toLowerCase().includes(target)) {
        locationScore = 0.7;
        reasons.push(`Near your preferred area (${property.area})`);
      } else {
        locationScore = 0.2;
      }
    }

    let typeScore = 0.5;
    if (query.propertyType) {
      if (property.propertyType === query.propertyType) {
        typeScore = 1;
        reasons.push(`Matches ${query.propertyType} preference`);
      } else {
        typeScore = 0;
      }
    }

    let bedroomScore = 0.5;
    if (query.minBedrooms !== undefined) {
      if (property.bedrooms >= query.minBedrooms) {
        bedroomScore = 1;
        reasons.push(`Meets ${query.minBedrooms}+ bedroom requirement`);
      } else {
        bedroomScore = Math.max(0, property.bedrooms / Math.max(1, query.minBedrooms));
      }
    }

    const totalScore = Math.round(
      (budgetScore * 0.35 +
        locationScore * 0.3 +
        typeScore * 0.2 +
        bedroomScore * 0.15) *
        100,
    );

    if (reasons.length === 0) {
      reasons.push('Available listing (add preferences for tailored ranking)');
    }

    return {
      property,
      score: totalScore,
      breakdown: {
        budget: Math.round(budgetScore * 100),
        location: Math.round(locationScore * 100),
        propertyType: Math.round(typeScore * 100),
        bedrooms: Math.round(bedroomScore * 100),
      },
      reasons,
    };
  }
}
