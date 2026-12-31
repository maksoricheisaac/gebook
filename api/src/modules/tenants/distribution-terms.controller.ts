import {
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TenantType } from '@prisma-client/enums';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { DistributionTermsService } from './distribution-terms.service';
import type { DistributionTermsResponse } from './dto/distribution-terms.response';

/**
 * Lecture des conditions de distribution en vigueur — utilisée par
 * `/create-workspace` pour afficher le texte à accepter avant la création
 * (brief §17). Authentifié seulement (`AuthGuard`) : aucune donnée sensible,
 * un lecteur doit pouvoir lire les conditions avant de créer son espace.
 */
@ApiTags('distribution-terms')
@Controller('distribution-terms')
@UseGuards(AuthGuard)
export class DistributionTermsController {
  constructor(private readonly terms: DistributionTermsService) {}

  @Get(':tenantType')
  activeFor(
    @Param('tenantType', new ParseEnumPipe(TenantType)) tenantType: TenantType,
  ): Promise<DistributionTermsResponse> {
    return this.terms.activeFor(tenantType);
  }
}
