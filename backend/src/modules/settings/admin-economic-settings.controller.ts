import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { Roles } from '@modules/auth/decorators/roles.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { EconomicSettingsService } from './economic-settings.service';
import {
  EconomicSettingsResponse,
  UpdateEconomicSettingsDto,
} from './dto/economic-settings.dto';

/** Réglages du modèle économique (retraits, simulateur) — brief « interface
 * de configuration du modèle économique », §4. Les commissions restent sur
 * `admin/commission-rules` (`AdminCommissionsController`), inchangé. */
@ApiTags('admin/settings')
@Controller('admin/economic-settings')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminEconomicSettingsController {
  constructor(private readonly settings: EconomicSettingsService) {}

  @Get()
  get(): Promise<EconomicSettingsResponse> {
    return this.settings.get();
  }

  @Put()
  update(
    @Body() dto: UpdateEconomicSettingsDto,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<EconomicSettingsResponse> {
    return this.settings.update(dto, admin.id);
  }
}
