import { createHash } from 'node:crypto';
import {
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AccessStatus, FileType } from '@prisma-client/enums';
import { PrismaService } from '../../prisma/prisma.service';
import type { RlsContext } from '../../prisma/rls-context';
import { publiclyVisible } from '@modules/catalog/works.service';
import {
  STORAGE_DRIVER,
  type StorageDriver,
} from '@modules/files/storage-driver';
import type {
  DownloadableFile,
  LibraryDownloadResponse,
  LibraryEntryResponse,
} from './dto/library.response';
import type { ListDownloadsQuery } from './dto/list-downloads.query';
import type { ListLibraryQuery } from './dto/list-library.query';

/** Réglage `download_limit` : `0` signifie « téléchargements illimités ». */
const UNLIMITED_DOWNLOADS = 0;

export interface DownloadContext {
  ipAddress?: string;
  userAgent?: string;
}

const libraryInclude = {
  work: { select: { title: true, slug: true, coverPath: true } },
  workFormat: { select: { formatType: true, deliveryType: true } },
  orderItem: { select: { authorName: true } },
};

@Injectable()
export class LibraryService {
  private readonly logger = new Logger(LibraryService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  async listForUser(
    userId: string,
    query: ListLibraryQuery,
  ): Promise<{
    data: LibraryEntryResponse[];
    meta: { page: number; perPage: number; total: number; totalPages: number };
  }> {
    const where = { userId };
    // `libraryInclude` inclut `work`/`workFormat`/`orderItem`, tous protégés
    // par RLS (Phase 4) ; et `work_files` n'est visible pour un fichier "full"
    // que si le lecteur possède un droit d'accès actif dans `reader_library` —
    // d'où le contexte RLS du lecteur réel pour toute cette méthode, bien que
    // `reader_library`/`downloads` elles-mêmes n'aient pas de RLS.
    const ctx: RlsContext = { userId, tenantId: null, isPlatformAdmin: false };

    const [total, entries, downloadLimit] = await Promise.all([
      this.prisma.readerLibrary.count({ where }),
      this.prisma.withRlsContext(ctx, (tx) =>
        tx.readerLibrary.findMany({
          where,
          include: {
            ...libraryInclude,
            _count: { select: { downloads: true } },
          },
          orderBy: { grantedAt: 'desc' },
          skip: (query.page - 1) * query.perPage,
          take: query.perPage,
        }),
      ),
      this.downloadLimit(),
    ]);

    // Un format sans fichier actif reste dans la bibliothèque, mais annonce
    // franchement qu'il n'est pas téléchargeable : mieux vaut le dire que
    // proposer un bouton qui échouera.
    const withFile = new Set(
      (
        await this.prisma.withRlsContext(ctx, (tx) =>
          tx.workFile.findMany({
            where: {
              workFormatId: { in: entries.map((entry) => entry.workFormatId) },
              fileType: FileType.full,
              isActive: true,
            },
            select: { workFormatId: true },
          }),
        )
      ).map((file) => file.workFormatId),
    );

    return {
      data: entries.map((entry) => ({
        id: entry.id,
        accessStatus: entry.accessStatus,
        grantedAt: entry.grantedAt.toISOString(),
        expiresAt: entry.expiresAt?.toISOString() ?? null,
        workTitle: entry.work.title,
        workSlug: entry.work.slug,
        authorName: entry.orderItem.authorName,
        coverPath: entry.work.coverPath,
        formatType: entry.workFormat.formatType,
        deliveryType: entry.workFormat.deliveryType,
        isDownloadable: withFile.has(entry.workFormatId),
        downloadCount: entry._count.downloads,
        downloadLimit,
      })),
      meta: {
        page: query.page,
        perPage: query.perPage,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.perPage)),
      },
    };
  }

  /**
   * Historique des téléchargements du lecteur — l'écran « Mes téléchargements »
   * du document validé (tâche B2, `docs/SPEC_B2_LIBRARY_DOWNLOADS.md`).
   *
   * Part de `reader_library` et non de `downloads` : l'écran liste **les
   * ouvrages possédés**, dont certains n'ont jamais été téléchargés. Partir des
   * téléchargements les ferait disparaître, alors que ce sont précisément ceux
   * qui portent la mention « Jamais téléchargé ».
   *
   * L'ordre — dernier téléchargement décroissant, jamais téléchargés en
   * dernier — porte sur un agrégat de relation, que Prisma ne sait pas trier.
   * Une requête SQL ordonne donc les identifiants de la page, puis les lignes
   * sont relues avec leurs relations. Les deux tables lues par cette requête
   * (`reader_library`, `downloads`) ne sont pas sous RLS, et elle ne rend que
   * des lignes dont `user_id` est celui du lecteur.
   */
  async listDownloadsForUser(
    userId: string,
    query: ListDownloadsQuery,
  ): Promise<{
    data: LibraryDownloadResponse[];
    meta: { page: number; perPage: number; total: number; totalPages: number };
  }> {
    const ctx: RlsContext = { userId, tenantId: null, isPlatformAdmin: false };

    const [total, page, downloadLimit] = await Promise.all([
      this.prisma.readerLibrary.count({ where: { userId } }),
      this.prisma.$queryRaw<
        { id: string; last_downloaded_at: Date | null; downloads: bigint }[]
      >`
        SELECT rl.id,
               MAX(d.downloaded_at) AS last_downloaded_at,
               COUNT(d.id) AS downloads
        FROM reader_library rl
        LEFT JOIN downloads d ON d.library_id = rl.id
        WHERE rl.user_id = ${userId}::uuid
        GROUP BY rl.id, rl.granted_at
        ORDER BY MAX(d.downloaded_at) DESC NULLS LAST, rl.granted_at DESC
        LIMIT ${query.perPage} OFFSET ${(query.page - 1) * query.perPage}
      `,
      this.downloadLimit(),
    ]);

    const ids = page.map((row) => row.id);
    if (ids.length === 0) {
      return { data: [], meta: this.pageMeta(query, total) };
    }

    // Les relations imbriquées passent par RLS (Phase 4), comme dans
    // `listForUser()` : sans le contexte du lecteur elles reviendraient nulles.
    const entries = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.readerLibrary.findMany({
        where: { id: { in: ids }, userId },
        include: libraryInclude,
      }),
    );

    // Une seule requête pour tous les fichiers de la page : une par ouvrage
    // ferait cinquante allers-retours sur une page pleine.
    const files = await this.prisma.withRlsContext(ctx, (tx) =>
      tx.workFile.findMany({
        where: {
          workFormatId: { in: entries.map((entry) => entry.workFormatId) },
          fileType: FileType.full,
          isActive: true,
        },
        select: { workFormatId: true, fileSize: true },
      }),
    );
    const fileByFormat = new Map(
      files.map((file) => [file.workFormatId, file.fileSize]),
    );

    const byId = new Map(entries.map((entry) => [entry.id, entry]));

    return {
      // L'ordre vient de la requête SQL : `findMany` ne le conserve pas.
      data: page.flatMap((row) => {
        const entry = byId.get(row.id);
        if (!entry) return [];

        return [
          {
            libraryId: entry.id,
            workTitle: entry.work.title,
            workSlug: entry.work.slug,
            authorName: entry.orderItem.authorName,
            coverPath: entry.work.coverPath,
            formatType: entry.workFormat.formatType,
            fileSize: fileByFormat.get(entry.workFormatId) ?? null,
            lastDownloadedAt: row.last_downloaded_at?.toISOString() ?? null,
            // `COUNT()` revient en `bigint` : un nombre, jamais une chaîne.
            downloadCount: Number(row.downloads),
            downloadLimit,
            isDownloadable:
              entry.accessStatus === AccessStatus.active &&
              fileByFormat.has(entry.workFormatId),
          },
        ];
      }),
      meta: this.pageMeta(query, total),
    };
  }

  private pageMeta(
    query: ListDownloadsQuery,
    total: number,
  ): { page: number; perPage: number; total: number; totalPages: number } {
    return {
      page: query.page,
      perPage: query.perPage,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.perPage)),
    };
  }

  /**
   * Téléchargement d'un ouvrage acheté, dans l'ordre exact de l'audit §34.
   *
   * Le droit d'accès est lu dans `reader_library` et nulle part ailleurs : cette
   * requête ne joint jamais `orders` (règle n° 17). Un remboursement révoque
   * l'accès sans toucher à l'historique de commande, et le refus doit suivre
   * immédiatement.
   */
  async download(
    libraryId: string,
    userId: string,
    context: DownloadContext,
  ): Promise<DownloadableFile> {
    // `libraryInclude` inclut `work`/`workFormat`/`orderItem` (RLS, Phase 4) :
    // contexte du lecteur réel nécessaire pour que ces relations imbriquées
    // ne reviennent pas `null`.
    const entry = await this.prisma.withRlsContext(
      { userId, tenantId: null, isPlatformAdmin: false },
      (tx) =>
        tx.readerLibrary.findUnique({
          where: { id: libraryId },
          include: libraryInclude,
        }),
    );

    // Propriété : un lecteur n'apprend pas l'existence de la bibliothèque d'un
    // autre. 404 et non 403, comme pour les commandes.
    if (!entry || entry.userId !== userId) {
      throw new NotFoundException(
        "Cet ouvrage n'est pas dans votre bibliothèque.",
      );
    }

    // Ici la ressource est bien la sienne : le refus peut donc être explicite.
    if (entry.accessStatus !== AccessStatus.active) {
      throw new ForbiddenException(
        entry.accessStatus === AccessStatus.revoked
          ? 'Votre accès à cet ouvrage a été révoqué.'
          : 'Votre accès à cet ouvrage a expiré.',
      );
    }

    if (entry.expiresAt && entry.expiresAt <= new Date()) {
      throw new ForbiddenException('Votre accès à cet ouvrage a expiré.');
    }

    const file = await this.prisma.withRlsContext(
      { userId, tenantId: null, isPlatformAdmin: false },
      (tx) =>
        tx.workFile.findFirst({
          where: {
            workFormatId: entry.workFormatId,
            fileType: FileType.full,
            isActive: true,
          },
          orderBy: { createdAt: 'desc' },
        }),
    );

    if (!file) {
      throw new NotFoundException(
        "Le fichier de cet ouvrage n'est pas encore disponible.",
      );
    }

    const limit = await this.downloadLimit();
    if (limit !== null) {
      const used = await this.prisma.download.count({
        where: { libraryId: entry.id },
      });
      if (used >= limit) {
        throw new ForbiddenException(
          `Vous avez atteint la limite de ${limit} téléchargements pour cet ouvrage.`,
        );
      }
    }

    const buffer = await this.readAndVerify(file.storagePath, file.checksum);

    // Journalisé avant diffusion : un téléchargement non tracé serait invisible
    // en cas de partage abusif (règle n° 20).
    await this.prisma.download.create({
      data: {
        libraryId: entry.id,
        userId,
        workFileId: file.id,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
    });

    return {
      buffer,
      fileName: this.downloadName(entry.work.title, file.storedName),
      mimeType: file.mimeType ?? 'application/octet-stream',
    };
  }

  /** Extrait gratuit : même chemin, sans contrôle de propriété (audit §34). */
  async sample(workSlug: string, formatId: string): Promise<DownloadableFile> {
    const format = await this.prisma.workFormat.findFirst({
      where: {
        id: formatId,
        // Un extrait ne s'obtient que sur une œuvre réellement publiée, avec le
        // même filtre de visibilité que le catalogue (règle n° 3) — et jamais
        // sur un format retiré de la vente.
        deletedAt: null,
        work: { slug: workSlug, ...publiclyVisible },
      },
      include: { work: { select: { title: true } } },
    });

    const file = format
      ? await this.prisma.workFile.findFirst({
          where: {
            workFormatId: format.id,
            fileType: FileType.sample,
            isActive: true,
          },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    if (!format || !file) {
      throw new NotFoundException(
        "Aucun extrait n'est disponible pour ce format.",
      );
    }

    return {
      buffer: await this.readAndVerify(file.storagePath, file.checksum),
      fileName: this.downloadName(
        `${format.work.title} - extrait`,
        file.storedName,
      ),
      mimeType: file.mimeType ?? 'application/octet-stream',
    };
  }

  /**
   * Lit le fichier et compare son empreinte à celle enregistrée au téléversement.
   * La colonne `checksum` existait sans jamais servir : elle permet de détecter
   * une corruption du disque plutôt que de livrer un fichier illisible.
   */
  private async readAndVerify(
    storagePath: string,
    expectedChecksum: string | null,
  ): Promise<Buffer> {
    let buffer: Buffer;
    try {
      buffer = await this.storage.readPrivate(storagePath);
    } catch (error) {
      this.logger.error(
        `Fichier introuvable sur le stockage : ${storagePath}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new NotFoundException(
        "Le fichier de cet ouvrage n'est pas disponible pour le moment.",
      );
    }

    if (expectedChecksum) {
      const actual = createHash('sha256').update(buffer).digest('hex');
      if (actual !== expectedChecksum) {
        this.logger.error(
          `Empreinte incorrecte pour ${storagePath} : fichier probablement corrompu.`,
        );
        throw new InternalServerErrorException(
          'Le fichier de cet ouvrage est endommagé. Notre équipe a été prévenue.',
        );
      }
    }

    return buffer;
  }

  /** `null` lorsque les téléchargements sont illimités. */
  private async downloadLimit(): Promise<number | null> {
    const setting = await this.prisma.setting.findUnique({
      where: { settingKey: 'download_limit' },
      select: { settingValue: true },
    });

    const limit = Number(setting?.settingValue);

    return Number.isInteger(limit) && limit > UNLIMITED_DOWNLOADS
      ? limit
      : null;
  }

  /**
   * Nom proposé au lecteur : le titre de l'œuvre, pas le nom aléatoire du
   * disque. Seule l'extension est reprise du fichier stocké.
   */
  private downloadName(title: string, storedName: string): string {
    const extension = storedName.split('.').pop() ?? 'bin';
    const safeTitle = title
      .toLowerCase()
      // Les ligatures françaises ne se décomposent pas en NFD : sans ces deux
      // remplacements, « Œuvres complètes » deviendrait « uvres-completes ».
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return `${safeTitle || 'ouvrage'}.${extension}`;
  }
}
