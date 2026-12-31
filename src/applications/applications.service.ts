import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PropertyStatus, RentalApplicationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateApplicationDto,
  UpdateApplicationStatusDto,
} from './dto/application.dto.js';

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, propertyId: string, dto: CreateApplicationDto) {
    const property = await this.prisma.property.findFirst({
      where: { id: propertyId, status: PropertyStatus.AVAILABLE },
      select: { id: true },
    });
    if (!property) {
      throw new NotFoundException('Available property not found');
    }

    try {
      return await this.prisma.rentalApplication.create({
        data: {
          userId,
          propertyId,
          status: RentalApplicationStatus.PENDING,
          message: dto.message?.trim() || null,
        },
        include: {
          property: { select: { id: true, title: true, city: true, area: true } },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'You have already submitted an application for this property',
        );
      }
      throw error;
    }
  }

  async listForTenant(userId: string) {
    return this.prisma.rentalApplication.findMany({
      where: { userId },
      include: {
        property: {
          select: { id: true, title: true, city: true, area: true, monthlyRent: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listForLandlord(landlordId: string) {
    return this.prisma.rentalApplication.findMany({
      where: { property: { ownerId: landlordId } },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        property: { select: { id: true, title: true, city: true, area: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateStatus(
    landlordId: string,
    applicationId: string,
    dto: UpdateApplicationStatusDto,
  ) {
    const application = await this.prisma.rentalApplication.findUnique({
      where: { id: applicationId },
      include: { property: { select: { ownerId: true } } },
    });
    if (!application) {
      throw new NotFoundException('Application not found');
    }
    if (application.property.ownerId !== landlordId) {
      throw new ForbiddenException(
        'You can only review applications for your own properties',
      );
    }
    if (application.status !== RentalApplicationStatus.PENDING) {
      throw new ConflictException(
        `Cannot transition application from ${application.status} to ${dto.status}`,
      );
    }

    return this.prisma.rentalApplication.update({
      where: { id: applicationId },
      data: { status: dto.status },
    });
  }
}
