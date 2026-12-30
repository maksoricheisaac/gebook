import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { PaginatedResponse } from '@common/pagination/pagination.query';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { buildRlsContext } from '../../prisma/rls-context';
import { CommissionsService } from './commissions.service';
import { ListQuery } from './dto/commission-rule.dto';
import { DateRangeQuery } from './dto/date-range.query';
import type {
  AuthorRevenueResponse,
  RevenueTimeseriesPoint,
  SalesTimeseriesPoint,
  TenantWorkSalesResponse,
} from './dto/statistics.response';
import { WorkSalesQuery } from './dto/work-sales.query';
import { RevenueStatisticsService } from './revenue-statistics.service';

/**
 * Revenus de l'auteur connecté.
 *
 * L'auteur est retrouvé par `authors.user_id`, jamais par un identifiant reçu du
 * client : un auteur ne doit pouvoir consulter que ses propres ventes. Un compte
 * sans fiche d'auteur rattachée n'a rien à voir ici (règle n° 4 — un auteur peut
 * exister sans compte, et un compte peut exister sans fiche d'auteur).
 */
@ApiTags('authors/revenue')
@Controller('authors/me')
@UseGuards(AuthGuard)
export class AuthorRevenueController {
  constructor(
    private readonly commissions: CommissionsService,
    private readonly statisticsService: RevenueStatisticsService,
  ) {}

  @Get('sales')
  async sales(
    @Query() query: ListQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.commissions.listSales(
      await this.commissions.authorIdForUser(user.id),
      query,
      buildRlsContext(user),
    );
  }

  @Get('revenue')
  async revenue(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AuthorRevenueResponse> {
    return this.commissions.revenue(
      await this.commissions.authorIdForUser(user.id),
      buildRlsContext(user),
    );
  }

  /** Ventes agrégées par œuvre — « Ventes par œuvre » de l’espace auteur (B12b). */
  @Get('sales/works')
  async workSales(
    @Query() query: WorkSalesQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaginatedResponse<TenantWorkSalesResponse>> {
    return this.statisticsService.authorWorkSales(
      await this.commissions.authorIdForUser(user.id),
      buildRlsContext(user),
      query,
    );
  }

  /** Exemplaires vendus jour par jour — graphe de la vue d’ensemble auteur (B12b). */
  @Get('sales/units-timeseries')
  async unitsTimeseries(
    @Query() range: DateRangeQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<SalesTimeseriesPoint[]> {
    return this.statisticsService.authorSalesTimeseries(
      await this.commissions.authorIdForUser(user.id),
      buildRlsContext(user),
      range,
    );
  }

  @Get('sales/timeseries')
  async salesTimeseries(
    @Query() range: DateRangeQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RevenueTimeseriesPoint[]> {
    return this.statisticsService.authorRevenueTimeseries(
      await this.commissions.authorIdForUser(user.id),
      buildRlsContext(user),
      range,
    );
  }
}
