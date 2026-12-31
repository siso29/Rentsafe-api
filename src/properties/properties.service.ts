import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PropertyStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreatePropertyDto,
  QueryPropertiesDto,
  UpdatePropertyDto,
} from './dto/property.dto.js';

const PROPERTY_INCLUDE = {
  images: { orderBy: { position: 'asc' as const } },
  owner: { select: { id: true, fullName: true } },
};

@Injectable()
export class PropertiesService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic(query: QueryPropertiesDto) {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const skip = (page - 1) * limit;

    const where: Prisma.PropertyWhereInput = {
      status: PropertyStatus.AVAILABLE,
    };

    if (query.city) {
      where.city = { equals: query.city.trim(), mode: 'insensitive' };
    }
    if (query.propertyType) {
      where.propertyType = query.propertyType;
    }
    if (query.bedrooms !== undefined) {
      where.bedrooms = { gte: query.bedrooms };
    }
    if (query.bathrooms !== undefined) {
      where.bathrooms = { gte: query.bathrooms };
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.monthlyRent = {};
      if (query.minPrice !== undefined) where.monthlyRent.gte = query.minPrice;
      if (query.maxPrice !== undefined) where.monthlyRent.lte = query.maxPrice;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { area: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
    }

    const orderBy: Prisma.PropertyOrderByWithRelationInput[] =
      query.sort === 'price-asc'
        ? [{ monthlyRent: 'asc' }, { id: 'desc' }]
        : query.sort === 'price-desc'
          ? [{ monthlyRent: 'desc' }, { id: 'desc' }]
          : [{ createdAt: 'desc' }, { id: 'desc' }];

    const [data, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        include: PROPERTY_INCLUDE,
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.property.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getPublicById(id: string) {
    const property = await this.prisma.property.findFirst({
      where: { id, status: PropertyStatus.AVAILABLE },
      include: PROPERTY_INCLUDE,
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    return property;
  }

  async listByOwner(ownerId: string) {
    return this.prisma.property.findMany({
      where: { ownerId },
      include: PROPERTY_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  async create(ownerId: string, dto: CreatePropertyDto) {
    return this.prisma.property.create({
      data: {
        ownerId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        propertyType: dto.propertyType,
        monthlyRent: dto.monthlyRent,
        city: dto.city?.trim() || 'Dire Dawa',
        area: dto.area.trim(),
        bedrooms: dto.bedrooms,
        bathrooms: dto.bathrooms,
        furnished: dto.furnished,
        status: PropertyStatus.DRAFT,
      },
      include: PROPERTY_INCLUDE,
    });
  }

  async update(ownerId: string, id: string, dto: UpdatePropertyDto) {
    const existing = await this.prisma.property.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Property not found');
    }
    if (existing.ownerId !== ownerId) {
      throw new ForbiddenException('You can only update your own properties');
    }

    return this.prisma.property.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.propertyType !== undefined ? { propertyType: dto.propertyType } : {}),
        ...(dto.monthlyRent !== undefined ? { monthlyRent: dto.monthlyRent } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.area !== undefined ? { area: dto.area.trim() } : {}),
        ...(dto.bedrooms !== undefined ? { bedrooms: dto.bedrooms } : {}),
        ...(dto.bathrooms !== undefined ? { bathrooms: dto.bathrooms } : {}),
        ...(dto.furnished !== undefined ? { furnished: dto.furnished } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: PROPERTY_INCLUDE,
    });
  }

  async remove(ownerId: string, id: string): Promise<void> {
    const existing = await this.prisma.property.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Property not found');
    }
    if (existing.ownerId !== ownerId) {
      throw new ForbiddenException('You can only delete your own properties');
    }

    try {
      await this.prisma.property.delete({ where: { id } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Cannot delete a property with existing rental applications',
        );
      }
      throw error;
    }
  }
}
