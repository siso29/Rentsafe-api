import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AdminOverviewStats {
  totalProperties: number;
  registeredUsers: number;
  pendingApplications: number;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(): Promise<AdminOverviewStats> {
    const [totalProperties, registeredUsers, pendingApplications] =
      await Promise.all([
        this.prisma.property.count(),
        this.prisma.user.count(),
        this.prisma.rentalApplication.count({
          where: { status: 'PENDING' },
        }),
      ]);

    return {
      totalProperties,
      registeredUsers,
      pendingApplications,
    };
  }
}
