import { Module } from '@nestjs/common';
import { ActivityLogService } from './activity-log.service';

/**
 * Module cœur du journal d'activité : expose uniquement `ActivityLogService`
 * sans dépendance vers `TenantsModule`, afin que les autres domaines métier
 * (dont `TenantsModule`) puissent l'importer sans créer de cycle.
 * Les routes HTTP d'administration vivent dans `AdminActivityLogModule`.
 */
@Module({
  providers: [ActivityLogService],
  exports: [ActivityLogService],
})
export class ActivityLogModule {}
