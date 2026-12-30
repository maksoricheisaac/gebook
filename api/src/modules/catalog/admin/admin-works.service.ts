import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import type { Work, WorkFormat, WorkTranslation } from '@prisma-client/client';
import {
  ContentLocale,
  WorkStatus,
  WorkVisibility,
} from '@prisma-client/enums';
import type { TenantMemberRole } from '@prisma-client/enums';
import { PrismaService } from '../../../prisma/prisma.service';
import { buildRlsContext } from '../../../prisma/rls-context';
import { ActivityLogService } from '@modules/activity-log/activity-log.service';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import {
  STORAGE_DRIVER,
  type StorageDriver,
} from '@modules/files/storage-driver';
import {
  EXTENSION_BY_MIME,
  UploadValidatorService,
} from '@modules/files/upload-validator.service';
import { TransactionalMailService } from '@modules/mail/transactional-mail.service';
import type { TenantContext } from '@common/tenancy/tenant-context';
import {
  assertCanWriteWork,
  getWorkWithAuthorOrThrow,
  translateWorkError,
  type WritePermission,
} from './admin-work.helpers';
import type {
  AdminListWorksQuery,
  AdminPaginatedResponse,
} from './dto/admin-list.query';
import type { CreateWorkDto, UpdateWorkDto } from './dto/work.dto';
import type { AdminWorkStats, WorkFileSummary } from './dto/work.response';

type WorkWithFormats = Work & {
  formats: (WorkFormat & { files: WorkFileSummary[] })[];
  translations: WorkTranslation[];
};

const workFileSummarySelect = {
  id: true,
  fileType: true,
  originalName: true,
  mimeType: true,
  fileSize: true,
  checksum: true,
  isActive: true,
  createdAt: true,
} as const;

const workInclude = {
  formats: {
    where: { deletedAt: null },
    orderBy: { formatType: 'asc' as const },
    include: {
      files: {
        where: { isActive: true },
        orderBy: { createdAt: 'desc' as const },
        select: workFileSummarySelect,
      },
    },
  },
  translations: true,
};

function resolveVisibility(
  status: WorkStatus | undefined,
  explicitVisibility: WorkVisibility | undefined,
): WorkVisibility | undefined {
  if (explicitVisibility !== undefined) {
    return explicitVisibility;
  }
  if (status === undefined) {
    return undefined;
  }
  return status === WorkStatus.published
    ? WorkVisibility.public
    : WorkVisibility.private;
}

const PRE_REVIEW_STATUSES: WorkStatus[] = [
  WorkStatus.draft,
  WorkStatus.submitted,
];

function assertAllowedStatus(
  permission: WritePermission,
  tenantRole: TenantMemberRole | null,
  currentStatus: WorkStatus | undefined,
  nextStatus: WorkStatus | undefined,
): void {
  if (nextStatus === undefined || nextStatus === currentStatus) {
    return;
  }

  if (permission === 'author-self') {
    if (!PRE_REVIEW_STATUSES.includes(nextStatus)) {
      throw new ForbiddenException(
        'En tant qu’auteur, vous pouvez enregistrer un brouillon ou le soumettre à la relecture — la publication revient à l’équipe éditoriale.',
      );
    }
    return;
  }

  if (tenantRole === 'editor') {
    const isSubmittingForReview =
      currentStatus === WorkStatus.submitted &&
      nextStatus === WorkStatus.under_review;
    const isCreatingPreReview =
      currentStatus === undefined && PRE_REVIEW_STATUSES.includes(nextStatus);

    if (!isSubmittingForReview && !isCreatingPreReview) {
      throw new ForbiddenException(
        'En tant qu’éditeur, vous pouvez faire passer une œuvre soumise en relecture — l’approbation et la publication reviennent à la direction de l’espace.',
      );
    }
  }
}

@Injectable()
export class AdminWorksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLog: ActivityLogService,
    private readonly uploadValidator: UploadValidatorService,
    private readonly transactionalMail: TransactionalMailService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  async stats(
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<AdminWorkStats> {
    const where: Prisma.WorkWhereInput = {
      deletedAt: null,
      ...(tenant.tenantId !== null && { tenantId: tenant.tenantId }),
    };

    const [total, published, submitted, draft] =
      await this.prisma.withRlsContext(
        buildRlsContext(admin, tenant.tenantId),
        (tx) =>
          Promise.all([
            tx.work.count({ where }),
            tx.work.count({ where: { ...where, status: 'published' } }),
            tx.work.count({ where: { ...where, status: 'submitted' } }),
            tx.work.count({ where: { ...where, status: 'draft' } }),
          ]),
      );

    return { total, published, submitted, draft };
  }

  async list(
    query: AdminListWorksQuery,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<AdminPaginatedResponse<WorkWithFormats>> {
    const where: Prisma.WorkWhereInput = {
      deletedAt: null,
      ...(query.q && {
        translations: {
          some: { title: { contains: query.q, mode: 'insensitive' } },
        },
      }),
      ...(query.authorId && { authorId: query.authorId }),
      ...(query.categoryId && { categoryId: query.categoryId }),
      ...(query.status && { status: query.status }),
      ...(tenant.tenantId !== null && { tenantId: tenant.tenantId }),
    };

    const [total, data] = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenant.tenantId),
      (tx) =>
        Promise.all([
          tx.work.count({ where }),
          tx.work.findMany({
            where,
            include: workInclude,
            orderBy: { createdAt: 'desc' },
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

  async findOne(
    id: string,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<WorkWithFormats> {
    const work = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenant.tenantId),
      (tx) =>
        tx.work.findFirst({
          where: {
            id,
            deletedAt: null,
            ...(tenant.tenantId !== null && { tenantId: tenant.tenantId }),
          },
          include: workInclude,
        }),
    );
    if (!work) {
      throw new NotFoundException("Cette œuvre n'existe pas.");
    }
    return work;
  }

  async create(
    dto: CreateWorkDto,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<Work> {
    const { publicationDate, translations, ...rest } = dto;

    const work = await this.prisma
      .withRlsContext(buildRlsContext(admin, tenant.tenantId), async (tx) => {
        // `findFirst` : on n'attache pas une œuvre neuve à un auteur
        // supprimé.
        const author = await tx.author.findFirst({
          where: { id: rest.authorId, deletedAt: null },
          select: { tenantId: true, userId: true },
        });
        if (!author) {
          throw new NotFoundException("Cet auteur n'existe pas.");
        }

        const permission = assertCanWriteWork(
          tenant,
          { tenantId: author.tenantId, authorUserId: author.userId },
          admin.id,
        );
        assertAllowedStatus(permission, tenant.role, undefined, rest.status);

        const visibility = resolveVisibility(rest.status, rest.visibility);
        return tx.work.create({
          data: {
            ...rest,
            tenantId: author.tenantId,
            ...(visibility !== undefined && { visibility }),
            ...(publicationDate && {
              publicationDate: new Date(publicationDate),
            }),
            title: translations.fr.title,
            subtitle: translations.fr.subtitle,
            shortDescription: translations.fr.shortDescription,
            description: translations.fr.description,
            tableOfContents: translations.fr.tableOfContents,
            translations: {
              create: [
                { locale: ContentLocale.fr, ...translations.fr },
                ...(translations.en
                  ? [{ locale: ContentLocale.en, ...translations.en }]
                  : []),
              ],
            },
          },
        });
      })
      .catch((error: unknown) => {
        throw translateWorkError(error);
      });

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.create',
      entityType: 'work',
      entityId: work.id,
      tenantId: work.tenantId,
    });

    return work;
  }

  async update(
    id: string,
    dto: UpdateWorkDto,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<WorkWithFormats> {
    const { publicationDate, translations, statusReason, ...rest } = dto;

    let previousStatus: WorkStatus | undefined;
    let notifyAuthor: { email: string; firstName: string } | null = null;

    const work = await this.prisma
      .withRlsContext(buildRlsContext(admin, tenant.tenantId), async (tx) => {
        const existing = await getWorkWithAuthorOrThrow(
          tx,
          id,
          tenant.tenantId,
        );
        previousStatus = existing.status;
        const permission = assertCanWriteWork(
          tenant,
          { tenantId: existing.tenantId, authorUserId: existing.author.userId },
          admin.id,
        );
        assertAllowedStatus(
          permission,
          tenant.role,
          existing.status,
          rest.status,
        );

        if (
          rest.status &&
          rest.status !== existing.status &&
          existing.author.userId &&
          (rest.status === WorkStatus.submitted ||
            rest.status === WorkStatus.approved ||
            rest.status === WorkStatus.rejected)
        ) {
          notifyAuthor = await tx.user.findUnique({
            where: { id: existing.author.userId },
            select: { email: true, firstName: true },
          });
        }

        const visibility = resolveVisibility(rest.status, rest.visibility);
        const updated = await tx.work.update({
          where: { id },
          data: {
            ...rest,
            ...(visibility !== undefined && { visibility }),
            ...(publicationDate && {
              publicationDate: new Date(publicationDate),
            }),
            ...(translations?.fr && {
              title: translations.fr.title,
              subtitle: translations.fr.subtitle,
              shortDescription: translations.fr.shortDescription,
              description: translations.fr.description,
              tableOfContents: translations.fr.tableOfContents,
            }),
          },
          include: workInclude,
        });

        if (translations?.fr) {
          await tx.workTranslation.upsert({
            where: { workId_locale: { workId: id, locale: ContentLocale.fr } },
            create: {
              workId: id,
              locale: ContentLocale.fr,
              ...translations.fr,
            },
            update: translations.fr,
          });
        }
        if (translations?.en) {
          await tx.workTranslation.upsert({
            where: { workId_locale: { workId: id, locale: ContentLocale.en } },
            create: {
              workId: id,
              locale: ContentLocale.en,
              ...translations.en,
            },
            update: translations.en,
          });
        }

        return updated;
      })
      .catch((error: unknown) => {
        throw translateWorkError(error);
      });

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.update',
      entityType: 'work',
      entityId: work.id,
      tenantId: work.tenantId,
      description:
        work.status === WorkStatus.rejected ? statusReason : undefined,
    });

    if (notifyAuthor && previousStatus !== work.status) {
      if (work.status === WorkStatus.submitted) {
        await this.transactionalMail.sendWorkSubmitted(
          notifyAuthor,
          work.title,
        );
      } else if (work.status === WorkStatus.approved) {
        await this.transactionalMail.sendWorkApproved(notifyAuthor, work.title);
      } else if (work.status === WorkStatus.rejected) {
        await this.transactionalMail.sendWorkRejected(
          notifyAuthor,
          work.title,
          statusReason ?? 'Aucun motif détaillé n’a été fourni.',
        );
      }
    }

    return work;
  }

  async remove(
    id: string,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<void> {
    await this.prisma
      .withRlsContext(buildRlsContext(admin, tenant.tenantId), async (tx) => {
        const existing = await tx.work.findFirst({
          where: {
            id,
            deletedAt: null,
            ...(tenant.tenantId !== null && { tenantId: tenant.tenantId }),
          },
        });
        if (!existing) {
          throw new NotFoundException("Cette œuvre n'existe pas.");
        }
        await tx.work.update({
          where: { id },
          data: { deletedAt: new Date() },
        });
      })
      .catch((error: unknown) => {
        throw translateWorkError(error);
      });

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.delete',
      entityType: 'work',
      entityId: id,
      tenantId: tenant.tenantId,
    });
  }

  async updateCover(
    id: string,
    file: Express.Multer.File,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<Work> {
    await this.prisma.withRlsContext(
      buildRlsContext(admin, tenant.tenantId),
      async (tx) => {
        const existing = await getWorkWithAuthorOrThrow(
          tx,
          id,
          tenant.tenantId,
        );
        assertCanWriteWork(
          tenant,
          { tenantId: existing.tenantId, authorUserId: existing.author.userId },
          admin.id,
        );
      },
    );

    const mime = await this.uploadValidator.validateImage(file);
    const stored = await this.storage.storePublic(
      file.buffer,
      'covers',
      EXTENSION_BY_MIME[mime],
    );

    const work = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenant.tenantId),
      (tx) =>
        tx.work.update({
          where: { id },
          data: { coverPath: stored.storagePath },
        }),
    );

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.cover',
      entityType: 'work',
      entityId: id,
      tenantId: tenant.tenantId,
    });

    return work;
  }
}
