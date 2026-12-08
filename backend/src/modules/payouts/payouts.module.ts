import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { AuthModule } from '@modules/auth/auth.module';
import { MailModule } from '@modules/mail/mail.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { TenantsModule } from '@modules/tenants/tenants.module';
import { AdminPayoutsController } from './admin-payouts.controller';
import { AdminPayoutsService } from './admin-payouts.service';
import { PayoutsController } from './payouts.controller';
import { PayoutsService } from './payouts.service';

@Module({
  imports: [
    AuthModule,
    MailModule,
    SettingsModule,
    TenantsModule,
    ActivityLogModule,
  ],
  controllers: [PayoutsController, AdminPayoutsController],
  providers: [PayoutsService, AdminPayoutsService],
})
export class PayoutsModule {}
