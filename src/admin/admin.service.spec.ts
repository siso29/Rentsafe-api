import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';

describe('AdminService', () => {
  it('returns live platform counts from Prisma', async () => {
    const prisma = {
      property: { count: vi.fn(async () => 12) },
      user: { count: vi.fn(async () => 34) },
      rentalApplication: { count: vi.fn(async () => 5) },
    };

    const service = new AdminService(prisma as never);
    const result = await service.getOverview();

    expect(result).toEqual({
      totalProperties: 12,
      registeredUsers: 34,
      pendingApplications: 5,
    });
    expect(prisma.rentalApplication.count).toHaveBeenCalledWith({
      where: { status: 'PENDING' },
    });
  });
});
