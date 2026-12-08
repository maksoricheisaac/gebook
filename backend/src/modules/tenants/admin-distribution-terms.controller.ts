import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { TenantType } from '@prisma-client/enums';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { Roles } from '@modules/auth/decorators/roles.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { DistributionTermsService } from './distribution-terms.service';
import { CreateDistributionTermsDto } from './dto/distribution-terms.dto';
import type { DistributionTermsResponse } from './dto/distribution-terms.response';

/**
 * Superadmin → Paramètres → Conditions de distribution (brief §16-19).
 */
@ApiTags('admin/distribution-terms')
@Controller('admin/distribution-terms')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminDistributionTermsController {
  constructor(private readonly terms: DistributionTermsService) {}

  @Get()
  list(
    @Query('tenantType') tenantType?: TenantType,
  ): Promise<DistributionTermsResponse[]> {
    return this.terms.listForAdmin(tenantType);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  publish(
    @Body() dto: CreateDistributionTermsDto,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<DistributionTermsResponse> {
    return this.terms.publish(dto, admin.id);
  }
}
