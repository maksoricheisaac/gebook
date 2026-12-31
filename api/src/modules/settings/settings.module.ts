import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { AuthModule } from '@modules/auth/auth.module';
import { AdminEconomicSettingsController } from './admin-economic-settings.controller';
import { AdminPreviewSettingsController } from './admin-preview-settings.controller';
import { AdminSiteSettingsController } from './admin-site-settings.controller';
import { EconomicSettingsService } from './economic-settings.service';
import { PreviewSettingsService } from './preview-settings.service';
import { SiteSettingsController } from './site-settings.controller';
import { SiteSettingsService } from './site-settings.service';

@Module({
  imports: [AuthModule, ActivityLogModule],
  controllers: [
    AdminEconomicSettingsController,
    AdminPreviewSettingsController,
    AdminSiteSettingsController,
    /* Seule route de réglages ouverte sans authentification : les coordonnées
       affichées en pied de page du site public. */
    SiteSettingsController,
  ],
  providers: [
    EconomicSettingsService,
    PreviewSettingsService,
    SiteSettingsService,
  ],
  exports: [
    EconomicSettingsService,
    PreviewSettingsService,
    SiteSettingsService,
  ],
})
export class SettingsModule {}
