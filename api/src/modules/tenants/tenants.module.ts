import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { AuthModule } from '@modules/auth/auth.module';
import { CommissionsModule } from '@modules/commissions/commissions.module';
import { FilesModule } from '@modules/files/files.module';
import { MailModule } from '@modules/mail/mail.module';
import { AdminDistributionTermsController } from './admin-distribution-terms.controller';
import { AdminTenantsController } from './admin-tenants.controller';
import { DistributionTermsController } from './distribution-terms.controller';
import { DistributionTermsService } from './distribution-terms.service';
import { TenantAccessGuard } from './guards/tenant-access.guard';
import { TeamController } from './team.controller';
import { TeamService } from './team.service';
import { TenantContextService } from './tenant-context.service';
import { TenantSettingsController } from './tenant-settings.controller';
import { TenantSettingsService } from './tenant-settings.service';
import { TenantsController } from './tenants.controller';
import { TenantsPublicController } from './tenants-public.controller';
import { TenantsService } from './tenants.service';

@Module({
  imports: [
    AuthModule,
    FilesModule,
    CommissionsModule,
    MailModule,
    ActivityLogModule,
  ],
  controllers: [
    TenantsController,
    TenantsPublicController,
    TeamController,
    TenantSettingsController,
    AdminTenantsController,
    DistributionTermsController,
    AdminDistributionTermsController,
  ],
  providers: [
    TenantsService,
    TenantContextService,
    TenantAccessGuard,
    TeamService,
    TenantSettingsService,
    DistributionTermsService,
  ],
  exports: [TenantContextService, TenantAccessGuard],
})
export class TenantsModule {}
