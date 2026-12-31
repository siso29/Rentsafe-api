import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PropertyImagesController } from './property-images.controller.js';
import { PropertyImagesService } from './property-images.service.js';

@Module({
  imports: [AuthModule],
  controllers: [PropertyImagesController],
  providers: [PropertyImagesService],
})
export class PropertyImagesModule {}
