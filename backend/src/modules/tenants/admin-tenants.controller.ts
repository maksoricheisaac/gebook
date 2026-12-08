import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { TenantType } from '@prisma-client/enums';
import { Roles } from '@modules/auth/decorators/roles.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import { TenantsService } from './tenants.service';

/**
 * Répertoire des tenants pour un platform_admin — sélection d'un tenant
 * précis lors de la création d'une règle de commission ou de conditions de
 * distribution qui lui sont propres (mission plateforme de paiement, §12-15).
 */
@ApiTags('admin/tenants')
@Controller('admin/tenants')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminTenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get()
  list(
    @Query('search') search?: string,
  ): Promise<{ id: string; name: string; slug: string; type: TenantType }[]> {
    return this.tenants.listAllForAdmin(search);
  }
}
