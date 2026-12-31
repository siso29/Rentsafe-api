import {
  Body,
  ConflictException,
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
import { UserRole, VerificationStatus } from '@prisma/client';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuthModule } from '../auth/auth.module.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';

export class CreateVerificationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  propertyId?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ReviewVerificationDto {
  @ApiProperty({ enum: [VerificationStatus.APPROVED, VerificationStatus.REJECTED] })
  @IsIn([VerificationStatus.APPROVED, VerificationStatus.REJECTED])
  status: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNotes?: string;
}

@ApiTags('verification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class VerificationController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('verification-requests')
  @Roles(UserRole.LANDLORD)
  @ApiOperation({ summary: 'Submit a landlord or property verification request' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateVerificationDto,
  ) {
    return this.prisma.verificationRequest.create({
      data: {
        userId: user.id,
        propertyId: dto.propertyId ?? null,
        notes: dto.notes?.trim() || null,
        status: VerificationStatus.PENDING,
      },
    });
  }

  @Get('verification-requests/mine')
  @Roles(UserRole.LANDLORD)
  @ApiOperation({ summary: 'List verification requests submitted by the landlord' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.verificationRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('admin/verification-requests')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'List all verification requests (admin only)' })
  listAll() {
    return this.prisma.verificationRequest.findMany({
      include: {
        requester: { select: { id: true, fullName: true, email: true } },
        property: { select: { id: true, title: true, city: true, area: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('admin/verification-requests/:id/review')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Approve or reject a pending verification request (admin only)' })
  async review(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewVerificationDto,
  ) {
    const existing = await this.prisma.verificationRequest.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Verification request not found');
    }
    if (existing.status !== VerificationStatus.PENDING) {
      throw new ConflictException(`Request is already ${existing.status}`);
    }

    return this.prisma.verificationRequest.update({
      where: { id },
      data: {
        status: dto.status,
        reviewNotes: dto.reviewNotes?.trim() || null,
        reviewedById: admin.id,
      },
    });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [VerificationController],
})
export class VerificationModule {}
