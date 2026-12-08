import { Module } from '@nestjs/common';
import { AuthModule } from '@modules/auth/auth.module';
import { TenantsModule } from '@modules/tenants/tenants.module';
import { ActivityLogModule } from './activity-log.module';
import { AdminActivityLogController } from './admin-activity-log.controller';

@Module({
  imports: [AuthModule, TenantsModule, ActivityLogModule],
  controllers: [AdminActivityLogController],
})
export class AdminActivityLogModule {}
