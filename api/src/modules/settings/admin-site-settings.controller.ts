import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { Roles } from '@modules/auth/decorators/roles.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { SiteSettingsService } from './site-settings.service';
import {
  SiteSettingsResponse,
  UpdateSiteSettingsDto,
} from './dto/site-settings.dto';

/** Écriture des coordonnées publiques du site : téléphone, WhatsApp, courriel,
 * adresse et comptes de réseaux sociaux affichés en pied de page. Réservée aux
 * administrateurs de la plateforme ; la lecture, elle, est publique. */
@ApiTags('admin/settings')
@Controller('admin/site-settings')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminSiteSettingsController {
  constructor(private readonly settings: SiteSettingsService) {}

  @Get()
  get(): Promise<SiteSettingsResponse> {
    return this.settings.get();
  }

  @Put()
  update(
    @Body() dto: UpdateSiteSettingsDto,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<SiteSettingsResponse> {
    return this.settings.update(dto, admin.id);
  }
}
