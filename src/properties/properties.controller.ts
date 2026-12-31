import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import {
  CreatePropertyDto,
  QueryPropertiesDto,
  UpdatePropertyDto,
} from './dto/property.dto.js';
import { PropertiesService } from './properties.service.js';

@ApiTags('properties')
@Controller()
export class PropertiesController {
  constructor(private readonly propertiesService: PropertiesService) {}

  @Get('properties')
  @ApiOperation({ summary: 'List publicly available properties with pagination and filters' })
  listPublic(@Query() query: QueryPropertiesDto) {
    return this.propertiesService.listPublic(query);
  }

  @Get('properties/:id')
  @ApiOperation({ summary: 'Get details of an available property' })
  getPublicById(@Param('id', ParseUUIDPipe) id: string) {
    return this.propertiesService.getPublicById(id);
  }

  @Get('landlord/properties')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.LANDLORD)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all properties owned by the authenticated landlord' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.propertiesService.listByOwner(user.id);
  }

  @Post('properties')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.LANDLORD)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new property listing as DRAFT' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePropertyDto,
  ) {
    return this.propertiesService.create(user.id, dto);
  }

  @Patch('properties/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.LANDLORD)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a property owned by the authenticated landlord' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePropertyDto,
  ) {
    return this.propertiesService.update(user.id, id, dto);
  }

  @Delete('properties/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.LANDLORD)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a property owned by the authenticated landlord' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.propertiesService.remove(user.id, id);
  }
}
