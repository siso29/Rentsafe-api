import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ApplicationsService } from './applications.service.js';
import {
  CreateApplicationDto,
  UpdateApplicationStatusDto,
} from './dto/application.dto.js';

@ApiTags('applications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post('properties/:propertyId/applications')
  @Roles(UserRole.TENANT)
  @ApiOperation({ summary: 'Submit a rental application for an available property' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body() dto: CreateApplicationDto,
  ) {
    return this.applicationsService.create(user.id, propertyId, dto);
  }

  @Get('tenant/applications')
  @Roles(UserRole.TENANT)
  @ApiOperation({ summary: 'List rental applications submitted by the tenant' })
  listForTenant(@CurrentUser() user: AuthenticatedUser) {
    return this.applicationsService.listForTenant(user.id);
  }

  @Get('landlord/applications')
  @Roles(UserRole.LANDLORD)
  @ApiOperation({ summary: 'List rental applications for the landlord properties' })
  listForLandlord(@CurrentUser() user: AuthenticatedUser) {
    return this.applicationsService.listForLandlord(user.id);
  }

  @Patch('landlord/applications/:id/status')
  @Roles(UserRole.LANDLORD)
  @ApiOperation({ summary: 'Accept or reject a pending application on an owned property' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationStatusDto,
  ) {
    return this.applicationsService.updateStatus(user.id, id, dto);
  }
}
