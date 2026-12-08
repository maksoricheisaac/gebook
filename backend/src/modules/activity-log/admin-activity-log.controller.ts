import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ActivityLogService } from './activity-log.service';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { CurrentTenant } from '@modules/tenants/decorators/current-tenant.decorator';
import { TenantAccessGuard } from '@modules/tenants/guards/tenant-access.guard';
import type { TenantContext } from '@modules/tenants/tenant-context';
import type { PaginatedActivityLogResponse } from './dto/activity-log.response';
import { ListActivityLogQuery } from './dto/list-activity-log.query';

/**
 * Journal d'activité : un superadmin voit tout, un owner/admin de tenant ne
 * voit que son propre espace (policy RLS `activity_logs_select`). Même garde
 * que `TenantSettingsController` : `TenantAccessGuard` laisse passer aussi
 * bien un platform_admin qu'un membre de tenant, le détail du rôle étant
 * vérifié par `ActivityLogService.list`.
 */
@ApiTags('admin/activity-log')
@Controller('admin/logs')
@UseGuards(AuthGuard, TenantAccessGuard)
export class AdminActivityLogController {
  constructor(private readonly activityLog: ActivityLogService) {}

  @Get()
  list(
    @Query() query: ListActivityLogQuery,
    @CurrentUser() admin: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<PaginatedActivityLogResponse> {
    return this.activityLog.list(admin, tenant, query);
  }
}
