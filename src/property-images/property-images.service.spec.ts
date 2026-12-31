import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { PropertyImagesService } from './property-images.service.js';

describe('PropertyImagesService', () => {
  const service = new PropertyImagesService({} as PrismaService);

  it('maps allowed image MIME types to safe extensions and rejects others', () => {
    expect(service.resolveExtension('image/jpeg')).toBe('.jpg');
    expect(service.resolveExtension('image/png')).toBe('.png');
    expect(service.resolveExtension('image/webp')).toBe('.webp');
    expect(() => service.resolveExtension('image/svg+xml')).toThrow(BadRequestException);
    expect(() => service.resolveExtension('application/pdf')).toThrow(BadRequestException);
  });

  it('rejects path traversal and unexpected filenames', () => {
    expect(() => service.resolveSafeFilePath('../.env')).toThrow(NotFoundException);
    expect(() => service.resolveSafeFilePath('shell.php')).toThrow(NotFoundException);
    expect(
      service.resolveSafeFilePath('550e8400-e29b-41d4-a716-446655440000.jpg'),
    ).toContain('550e8400-e29b-41d4-a716-446655440000.jpg');
  });
});
