import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { MaintenanceStatus, UserRole } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthModule } from '../auth/auth.module.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';

export class CreateMaintenanceDto {
  @ApiProperty({ example: 'Leaking kitchen sink' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title: string;

  @ApiProperty({ example: 'Water drips steadily under the sink cabinet.' })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description: string;
}

export class UpdateMaintenanceStatusDto {
  @ApiProperty({ enum: MaintenanceStatus })
  @IsEnum(MaintenanceStatus)
  status: MaintenanceStatus;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  landlordNote?: string;
}

@ApiTags('maintenance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class MaintenanceController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('properties/:propertyId/maintenance')
  @Roles(UserRole.TENANT)
  @ApiOperation({ summary: 'Submit a maintenance request for a property' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body() dto: CreateMaintenanceDto,
  ) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true },
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }

    return this.prisma.maintenanceRequest.create({
      data: {
        tenantId: user.id,
        propertyId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        status: MaintenanceStatus.OPEN,
      },
    });
  }

  @Get('tenant/maintenance')
  @Roles(UserRole.TENANT)
  @ApiOperation({ summary: 'List maintenance requests submitted by the tenant' })
  listForTenant(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.maintenanceRequest.findMany({
      where: { tenantId: user.id },
      include: { property: { select: { id: true, title: true, city: true, area: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('landlord/maintenance')
  @Roles(UserRole.LANDLORD)
  @ApiOperation({ summary: 'List maintenance requests for properties owned by the landlord' })
  listForLandlord(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.maintenanceRequest.findMany({
      where: { property: { ownerId: user.id } },
      include: {
        tenant: { select: { id: true, fullName: true } },
        property: { select: { id: true, title: true, city: true, area: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('landlord/maintenance/:id/status')
  @Roles(UserRole.LANDLORD)
  @ApiOperation({ summary: 'Update status on a maintenance request for an owned property' })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMaintenanceStatusDto,
  ) {
    const record = await this.prisma.maintenanceRequest.findUnique({
      where: { id },
      include: { property: { select: { ownerId: true } } },
    });
    if (!record) {
      throw new NotFoundException('Maintenance request not found');
    }
    if (record.property.ownerId !== user.id) {
      throw new ForbiddenException('You can only manage maintenance for your own properties');
    }
    if (record.status === MaintenanceStatus.CLOSED) {
      throw new BadRequestException('Cannot update a closed maintenance request');
    }

    return this.prisma.maintenanceRequest.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.landlordNote !== undefined
          ? { landlordNote: dto.landlordNote.trim() }
          : {}),
      },
    });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [MaintenanceController],
})
export class MaintenanceModule {}
