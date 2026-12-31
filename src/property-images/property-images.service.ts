import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';

export const MAX_IMAGES_PER_PROPERTY = 8;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export interface UploadedImageFile {
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class PropertyImagesService {
  private readonly storageDir = path.resolve(process.cwd(), 'uploads', 'property-images');

  constructor(private readonly prisma: PrismaService) {}

  resolveExtension(mimetype: string): string {
    const ext = ALLOWED_MIME_TYPES[mimetype.toLowerCase()];
    if (!ext) {
      throw new BadRequestException(
        'Unsupported image type. Allowed: image/jpeg, image/png, image/webp',
      );
    }
    return ext;
  }

  resolveSafeFilePath(filename: string): string {
    const safeName = path.basename(filename);
    if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(safeName)) {
      throw new NotFoundException('Image not found');
    }
    const resolved = path.resolve(this.storageDir, safeName);
    if (!resolved.startsWith(this.storageDir + path.sep)) {
      throw new NotFoundException('Image not found');
    }
    return resolved;
  }

  async upload(
    ownerId: string,
    propertyId: string,
    file?: UploadedImageFile,
  ) {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Image file is required');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new BadRequestException('Image file must not exceed 5 MB');
    }

    const ext = this.resolveExtension(file.mimetype);

    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      include: { images: { orderBy: { position: 'desc' }, take: 1 } },
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    if (property.ownerId !== ownerId) {
      throw new ForbiddenException('You can only upload images to your own properties');
    }

    const count = await this.prisma.propertyImage.count({ where: { propertyId } });
    if (count >= MAX_IMAGES_PER_PROPERTY) {
      throw new BadRequestException(
        `A property can have at most ${MAX_IMAGES_PER_PROPERTY} images`,
      );
    }

    const storageKey = `${randomUUID()}${ext}`;
    await mkdir(this.storageDir, { recursive: true });
    await writeFile(path.join(this.storageDir, storageKey), file.buffer);

    const nextPosition = property.images.length > 0 ? property.images[0].position + 1 : 0;

    try {
      return await this.prisma.propertyImage.create({
        data: {
          propertyId,
          storageKey,
          position: nextPosition,
        },
      });
    } catch (error) {
      await unlink(path.join(this.storageDir, storageKey)).catch(() => undefined);
      throw error;
    }
  }

  async remove(ownerId: string, propertyId: string, imageId: string): Promise<void> {
    const image = await this.prisma.propertyImage.findFirst({
      where: { id: imageId, propertyId },
      include: { property: { select: { ownerId: true } } },
    });
    if (!image) {
      throw new NotFoundException('Image not found');
    }
    if (image.property.ownerId !== ownerId) {
      throw new ForbiddenException('You can only delete images from your own properties');
    }

    await this.prisma.propertyImage.delete({ where: { id: imageId } });
    await unlink(path.join(this.storageDir, path.basename(image.storageKey))).catch(
      () => undefined,
    );
  }
}
