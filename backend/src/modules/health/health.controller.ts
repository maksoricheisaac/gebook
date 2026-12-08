import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { HealthReport } from './dto/health.response';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /**
   * Sonde de disponibilité. Répond toujours 200 lorsque le processus est vivant :
   * l'état de la base est décrit dans le corps, ce qui permet à une supervision de
   * distinguer « API éteinte » de « API debout, base injoignable ».
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  check(): Promise<HealthReport> {
    return this.health.check();
  }

  /**
   * Sonde de préparation utilisée par Docker (`HEALTHCHECK`) : renvoie 503 tant
   * que PostgreSQL ne répond pas, pour éviter que `depends_on: service_healthy`
   * ou le répartiteur de charge n'achemine du trafic vers une API aveugle.
   */
  @Get('ready')
  async ready(): Promise<HealthReport> {
    const report = await this.health.check();
    if (report.database !== 'up') {
      throw new ServiceUnavailableException(report);
    }
    return report;
  }
}
