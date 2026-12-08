import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { AuthModule } from '@modules/auth/auth.module';
import { AdminEconomicSettingsController } from './admin-economic-settings.controller';
import { AdminPreviewSettingsController } from './admin-preview-settings.controller';
import { EconomicSettingsService } from './economic-settings.service';
import { PreviewSettingsService } from './preview-settings.service';

@Module({
  imports: [AuthModule, ActivityLogModule],
  controllers: [
    AdminEconomicSettingsController,
    AdminPreviewSettingsController,
  ],
  providers: [EconomicSettingsService, PreviewSettingsService],
  exports: [EconomicSettingsService, PreviewSettingsService],
})
export class SettingsModule {}
