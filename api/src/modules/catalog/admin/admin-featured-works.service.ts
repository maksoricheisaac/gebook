import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import type { Work } from '@prisma-client/client';
import { WorkStatus, WorkVisibility } from '@prisma-client/enums';
import { PrismaService } from '../../../prisma/prisma.service';
import type { RlsContext } from '../../../prisma/rls-context';
import { ActivityLogService } from '@modules/activity-log/activity-log.service';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { translateWorkError } from './admin-work.helpers';
import type {
  AdminListQuery,
  AdminPaginatedResponse,
} from './dto/admin-list.query';
import type { SetFeaturedDto } from './dto/work.dto';
import type { FeaturableWork } from './dto/work.response';

/**
 * Curation « à la une » (SuperAdmin uniquement, plateforme entière).
 */
@Injectable()
export class AdminFeaturedWorksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLog: ActivityLogService,
  ) {}

  /**
   * Catalogue de curation « à la une » — restreint aux œuvres publiées ET
   * `visibility: public` (même critère que `WorksService#publiclyVisible`).
   */
  async listFeaturable(
    query: AdminListQuery,
  ): Promise<AdminPaginatedResponse<FeaturableWork>> {
    const ctx: RlsContext = {
      userId: null,
      tenantId: null,
      isPlatformAdmin: true,
    };
    const where: Prisma.WorkWhereInput = {
      status: WorkStatus.published,
      visibility: WorkVisibility.public,
      deletedAt: null,
      ...(query.q && {
        translations: {
          some: { title: { contains: query.q, mode: 'insensitive' } },
        },
      }),
    };

    const [total, data] = await this.prisma.withRlsContext(ctx, (tx) =>
      Promise.all([
        tx.work.count({ where }),
        tx.work.findMany({
          where,
          select: {
            id: true,
            title: true,
            slug: true,
            coverPath: true,
            featured: true,
            featuredRank: true,
            publishedAt: true,
            author: { select: { penName: true } },
            tenant: { select: { name: true } },
          },
          orderBy: [
            { featured: 'desc' },
            { featuredRank: 'asc' },
            { publishedAt: 'desc' },
          ],
          skip: (query.page - 1) * query.perPage,
          take: query.perPage,
        }),
      ]),
    );

    return {
      data,
      meta: {
        page: query.page,
        perPage: query.perPage,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.perPage)),
      },
    };
  }

  async setFeatured(
    id: string,
    dto: SetFeaturedDto,
    admin: AuthenticatedUser,
  ): Promise<Work> {
    const ctx: RlsContext = {
      userId: null,
      tenantId: null,
      isPlatformAdmin: true,
    };

    const work = await this.prisma
      .withRlsContext(ctx, async (tx) => {
        const existing = await tx.work.findFirst({
          where: { id, deletedAt: null },
        });
        if (!existing) {
          throw new NotFoundException("Cette œuvre n'existe pas.");
        }
        if (
          dto.featured &&
          (existing.status !== WorkStatus.published ||
            existing.visibility !== WorkVisibility.public)
        ) {
          throw new ForbiddenException(
            'Seule une œuvre publiée et de visibilité publique peut être mise en avant.',
          );
        }

        return tx.work.update({
          where: { id },
          data: {
            featured: dto.featured,
            featuredRank: dto.featured ? (dto.featuredRank ?? null) : null,
          },
        });
      })
      .catch((error: unknown) => {
        throw translateWorkError(error);
      });

    await this.activityLog.record({
      userId: admin.id,
      action: dto.featured ? 'admin.work.feature' : 'admin.work.unfeature',
      entityType: 'work',
      entityId: id,
      tenantId: work.tenantId,
    });

    return work;
  }
}
