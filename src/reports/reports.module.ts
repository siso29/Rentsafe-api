import {
  Body,
  Controller,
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
import { ReportStatus, UserRole } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthModule } from '../auth/auth.module.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';

export class CreateReportDto {
  @ApiProperty({ example: 'Suspicious pricing or duplicate listing' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  reason: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}

export class UpdateReportStatusDto {
  @ApiProperty({ enum: ReportStatus })
  @IsEnum(ReportStatus)
  status: ReportStatus;
}

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('properties/:propertyId/reports')
  @Roles(UserRole.TENANT, UserRole.LANDLORD)
  @ApiOperation({ summary: 'Report a suspicious listing for admin review' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body() dto: CreateReportDto,
  ) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true },
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }

    return this.prisma.listingReport.create({
      data: {
        reporterId: user.id,
        propertyId,
        reason: dto.reason.trim(),
        details: dto.details?.trim() || null,
        status: ReportStatus.OPEN,
      },
    });
  }

  @Get('admin/reports')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'List suspicious listing reports (admin only)' })
  listAll() {
    return this.prisma.listingReport.findMany({
      include: {
        reporter: { select: { id: true, fullName: true, email: true } },
        property: { select: { id: true, title: true, city: true, area: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('admin/reports/:id/status')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update moderation status of a report (admin only)' })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportStatusDto,
  ) {
    const existing = await this.prisma.listingReport.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Report not found');
    }

    return this.prisma.listingReport.update({
      where: { id },
      data: { status: dto.status },
    });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [ReportsController],
})
export class ReportsModule {}
