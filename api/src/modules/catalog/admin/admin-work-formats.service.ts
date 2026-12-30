import {
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma-client/client';
import type { WorkFormat } from '@prisma-client/client';
import { FileType } from '@prisma-client/enums';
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
import { PreviewGenerationService } from '@modules/preview/preview-generation.service';
import type { TenantContext } from '@common/tenancy/tenant-context';
import {
  assertCanWriteWork,
  getWorkWithAuthorOrThrow,
} from './admin-work.helpers';
import type { CreateWorkFormatDto, UpdateWorkFormatDto } from './dto/work.dto';
import type { FilePreview, WorkFileSummary } from './dto/work.response';

/**
 * Gestion des formats d'une œuvre et de leurs fichiers privés (PDF, extraits).
 */
@Injectable()
export class AdminWorkFormatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLog: ActivityLogService,
    private readonly uploadValidator: UploadValidatorService,
    private readonly previewGeneration: PreviewGenerationService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  async createFormat(
    workId: string,
    dto: CreateWorkFormatDto,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<WorkFormat> {
    const format = await this.prisma
      .withRlsContext(buildRlsContext(admin, tenant.tenantId), async (tx) => {
        const work = await getWorkWithAuthorOrThrow(
          tx,
          workId,
          tenant.tenantId,
        );
        assertCanWriteWork(
          tenant,
          { tenantId: work.tenantId, authorUserId: work.author.userId },
          admin.id,
        );
        // Suppression douce : un format du même type peut exister en base
        // tout en étant retiré de la vente. L'unicité `[workId, formatType]`
        // interdit d'en créer un second — on réactive donc la ligne avec les
        // nouvelles valeurs, ce qui rend aussi leur accès aux lecteurs qui
        // l'avaient déjà acheté. Un format du même type encore actif reste un
        // conflit (règle métier n° 2).
        const sameType = await tx.workFormat.findFirst({
          where: { workId, formatType: dto.formatType },
        });
        if (sameType !== null) {
          if (sameType.deletedAt === null) {
            throw new ConflictException(
              'Cette œuvre possède déjà un format de ce type.',
            );
          }
          return tx.workFormat.update({
            where: { id: sameType.id },
            data: { ...dto, deletedAt: null },
          });
        }
        return tx.workFormat.create({ data: { ...dto, workId } });
      })
      .catch((error: unknown) => {
        throw translateFormatError(error);
      });

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.format.create',
      entityType: 'work_format',
      entityId: format.id,
      tenantId: tenant.tenantId,
    });

    return format;
  }

  async updateFormat(
    workId: string,
    formatId: string,
    dto: UpdateWorkFormatDto,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<WorkFormat> {
    const format = await this.prisma
      .withRlsContext(buildRlsContext(admin, tenant.tenantId), async (tx) => {
        await this.findFormatOrThrow(tx, workId, formatId);
        return tx.workFormat.update({ where: { id: formatId }, data: dto });
      })
      .catch((error: unknown) => {
        throw translateFormatError(error);
      });

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.format.update',
      entityType: 'work_format',
      entityId: format.id,
      tenantId: tenant.tenantId,
    });

    return format;
  }

  async removeFormat(
    workId: string,
    formatId: string,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<void> {
    await this.prisma
      .withRlsContext(buildRlsContext(admin, tenant.tenantId), async (tx) => {
        await this.findFormatOrThrow(tx, workId, formatId);
        // Suppression douce : `order_items` et `reader_library` référencent
        // ce format — l'effacer couperait l'accès d'un lecteur qui a payé
        // (voir `WorkFormat.deletedAt`).
        await tx.workFormat.update({
          where: { id: formatId },
          data: { deletedAt: new Date() },
        });
      })
      .catch((error: unknown) => {
        throw translateFormatError(error);
      });

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.format.delete',
      entityType: 'work_format',
      entityId: formatId,
      tenantId: tenant.tenantId,
    });
  }

  async uploadFormatFile(
    workId: string,
    formatId: string,
    file: Express.Multer.File,
    fileType: FileType,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<WorkFileSummary> {
    const format = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenant.tenantId),
      async (tx) => {
        const work = await getWorkWithAuthorOrThrow(
          tx,
          workId,
          tenant.tenantId,
        );
        assertCanWriteWork(
          tenant,
          { tenantId: work.tenantId, authorUserId: work.author.userId },
          admin.id,
        );
        return this.findFormatOrThrow(tx, workId, formatId);
      },
    );

    const mime = await this.uploadValidator.validateWorkFile(
      file,
      format.formatType,
    );
    // Stocké hors de toute racine servie publiquement : règle métier n° 19.
    const stored = await this.storage.storePrivate(
      file.buffer,
      `works/${workId}`,
      EXTENSION_BY_MIME[mime],
    );

    const workFile = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenant.tenantId),
      (tx) =>
        tx.workFile.create({
          data: {
            workFormatId: formatId,
            fileType,
            originalName: file.originalname,
            storedName: stored.storedName,
            storagePath: stored.storagePath,
            mimeType: mime,
            fileSize: stored.size,
            checksum: stored.checksum,
          },
        }),
    );

    await this.activityLog.record({
      userId: admin.id,
      action: 'admin.work.format.file',
      entityType: 'work_file',
      entityId: workFile.id,
      tenantId: tenant.tenantId,
    });

    if (fileType === FileType.full) {
      this.previewGeneration.generateInBackground(formatId);
    }

    return {
      id: workFile.id,
      fileType: workFile.fileType,
      originalName: workFile.originalName,
      mimeType: workFile.mimeType,
      fileSize: workFile.fileSize,
      checksum: workFile.checksum,
      isActive: workFile.isActive,
      createdAt: workFile.createdAt,
    };
  }

  /** Aperçu d'un fichier déjà téléversé, pour vérification éditoriale. */
  async previewFile(
    workId: string,
    formatId: string,
    fileId: string,
    admin: AuthenticatedUser,
    tenant: TenantContext,
  ): Promise<FilePreview> {
    const file = await this.prisma.withRlsContext(
      buildRlsContext(admin, tenant.tenantId),
      async (tx) => {
        await getWorkWithAuthorOrThrow(tx, workId, tenant.tenantId);
        await this.findFormatOrThrow(tx, workId, formatId);
        const found = await tx.workFile.findFirst({
          where: { id: fileId, workFormatId: formatId },
        });
        if (!found) {
          throw new NotFoundException("Ce fichier n'existe pas.");
        }
        return found;
      },
    );

    return {
      buffer: await this.readAndVerifyPrivateFile(
        file.storagePath,
        file.checksum,
      ),
      fileName: file.originalName ?? file.storedName,
      mimeType: file.mimeType ?? 'application/octet-stream',
    };
  }

  private async readAndVerifyPrivateFile(
    storagePath: string,
    expectedChecksum: string | null,
  ): Promise<Buffer> {
    let buffer: Buffer;
    try {
      buffer = await this.storage.readPrivate(storagePath);
    } catch {
      throw new NotFoundException(
        "Ce fichier n'est pas disponible pour le moment.",
      );
    }

    if (expectedChecksum) {
      const actual = createHash('sha256').update(buffer).digest('hex');
      if (actual !== expectedChecksum) {
        throw new InternalServerErrorException(
          'Ce fichier est endommagé. Notre équipe a été prévenue.',
        );
      }
    }

    return buffer;
  }

  private async findFormatOrThrow(
    tx: Prisma.TransactionClient,
    workId: string,
    formatId: string,
  ): Promise<WorkFormat> {
    // `findFirst` : la suppression douce ajoute un critère non unique.
    const format = await tx.workFormat.findFirst({
      where: { id: formatId, deletedAt: null },
    });
    if (!format || format.workId !== workId) {
      throw new NotFoundException("Ce format n'existe pas pour cette œuvre.");
    }
    return format;
  }
}

function translateFormatError(error: unknown): Error {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // Règle métier n° 2 : une œuvre ne peut avoir qu'un seul format de chaque type.
    if (error.code === 'P2002') {
      return new ConflictException(
        'Cette œuvre possède déjà un format de ce type.',
      );
    }
    if (error.code === 'P2025') {
      return new NotFoundException("Ce format n'existe pas.");
    }
    if (error.code === 'P2003') {
      return new ConflictException(
        'Ce format a encore des commandes associées.',
      );
    }
  }
  return error as Error;
}
