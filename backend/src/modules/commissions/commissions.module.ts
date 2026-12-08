import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { AuthModule } from '@modules/auth/auth.module';
import { AdminCommissionRulesService } from './admin-commission-rules.service';
import { AdminCommissionsController } from './admin-commissions.controller';
import { AuthorRevenueController } from './author-revenue.controller';
import { CommissionsService } from './commissions.service';
import { RevenueStatisticsService } from './revenue-statistics.service';

@Module({
  imports: [AuthModule, ActivityLogModule],
  controllers: [AdminCommissionsController, AuthorRevenueController],
  providers: [
    CommissionsService,
    RevenueStatisticsService,
    AdminCommissionRulesService,
  ],
  // Le module de paiement fige les répartitions dans sa propre transaction ;
  // `RevenueStatisticsService` sert les tableaux de bord admin et tenant.
  exports: [CommissionsService, RevenueStatisticsService],
})
export class CommissionsModule {}
