import { Inject, Injectable, Logger } from '@nestjs/common';
import { PreviewStatus } from '@prisma-client/enums';
import { PrismaService } from '../../prisma/prisma.service';
import { SYSTEM_CONTEXT } from '../../prisma/rls-context';
import {
  STORAGE_DRIVER,
  type StorageDriver,
} from '@modules/files/storage-driver';
import { PreviewSettingsService } from '@modules/settings/preview-settings.service';
import { PdfRasterizerService } from './pdf-rasterizer.service';

/**
 * Génère une fois pour toutes les pages prévisualisables d'un format
 * numérique, depuis son fichier `full` le plus récent (brief §6) — jamais à
 * la volée sur une requête de lecture. Déclenchée juste après l'upload
 * (`AdminWorksService.uploadFormatFile`), en tâche de fond : la réponse HTTP
 * de l'upload ne l'attend pas (aucune file de tâches durable dans ce projet —
 * limite connue et assumée pour cette V1 ; un échec ou un redémarrage pendant
 * la génération laisse le format en `pending`, ré-déclenchable en
 * re-téléversant le fichier).
 *
 * Traitement système déclenché par une action déjà autorisée en amont
 * (l'upload lui-même, vérifié par `AdminWorksService`) : `SYSTEM_CONTEXT`,
 * même principe que `PaymentsService.applyOutcome` pour un webhook — aucune
 * session utilisateur à ce stade, mais une autorité légitime pour les
 * écritures que cette tâche doit faire (`work_formats`, `work_preview_pages`
 * sont protégées par RLS comme le reste du catalogue).
 */
@Injectable()
export class PreviewGenerationService {
  private readonly logger = new Logger(PreviewGenerationService.name);
  private readonly running = new Set<string>();
  /**
   * Formats dont on sait déjà que toutes les pages du PDF sont rendues.
   *
   * Évite de relire le fichier à chaque ouverture d'un ouvrage possédé, dans
   * le seul cas ambigu : `previewPageCount` exactement égal au plafond, qui
   * peut aussi bien signifier « le PDF fait précisément ce nombre de pages »
   * que « le rendu s'est arrêté au plafond ». Mémoire de processus, comme
   * `running` : un redémarrage coûte une relecture par format, pas une
   * reconversion.
   */
  private readonly complete = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly rasterizer: PdfRasterizerService,
    private readonly previewSettings: PreviewSettingsService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  /** Fire-and-forget : ne rejette jamais, toute erreur se termine en
   * `previewStatus: failed` plutôt que de remonter à l'appelant HTTP. */
  generateInBackground(workFormatId: string): void {
    // Une seule génération à la fois par format : plusieurs visiteurs qui
    // ouvrent l'aperçu au même moment ne déclenchent pas plusieurs rendus.
    if (this.running.has(workFormatId)) return;
    this.running.add(workFormatId);
    void this.generate(workFormatId)
      .catch((error: unknown) => {
        this.logger.error(
          `Génération de preview inattendue en échec pour le format ${workFormatId}.`,
          error instanceof Error ? error.stack : undefined,
        );
      })
      .finally(() => this.running.delete(workFormatId));
  }

  /**
   * Rend la tranche de pages suivante d'un format déjà prévisualisable.
   *
   * Un ouvrage acheté — ou ouvert par son équipe éditoriale — n'a pas de
   * plafond de pages consultables : `resolvePreviewPolicy()` lui renvoie
   * `maxPages: null`. Mais seules `maxRenderPages` pages ont été rasterisées
   * au téléversement, si bien qu'un lecteur qui avait payé un roman de trois
   * cents pages s'arrêtait net à la soixantième, sans que rien ne le lui dise.
   *
   * L'extension se fait par tranches de `maxRenderPages`, jamais d'un coup :
   * le brief §6 interdit la conversion illimitée, et c'est ce plafond-là que
   * la tranche respecte. Chaque ouverture en ajoute une ; la lecture en cours
   * n'attend rien, elle sert les pages déjà rendues.
   *
   * Les pages existantes ne sont pas supprimées — contrairement à
   * `generate()`, le fichier n'a pas changé : on ajoute à la suite.
   */
  extendInBackground(workFormatId: string): void {
    if (this.complete.has(workFormatId) || this.running.has(workFormatId)) {
      return;
    }
    this.running.add(workFormatId);
    void this.extend(workFormatId)
      .catch((error: unknown) => {
        this.logger.error(
          `Extension de preview inattendue en échec pour le format ${workFormatId}.`,
          error instanceof Error ? error.stack : undefined,
        );
      })
      .finally(() => this.running.delete(workFormatId));
  }

  private async extend(workFormatId: string): Promise<void> {
    const format = await this.loadRenderableFormat(workFormatId);
    if (!format) return;

    const file = format.files[0];
    if (!file) return;

    const rendered = format.previewPageCount ?? 0;
    if (rendered === 0) return;

    const buffer = await this.storage.readPrivate(file.storagePath);
    const settings = await this.previewSettings.get();
    const totalPages = await this.rasterizer.pageCount(buffer);

    if (rendered >= totalPages) {
      this.complete.add(workFormatId);
      return;
    }

    const upTo = Math.min(totalPages, rendered + settings.maxRenderPages);

    try {
      await this.renderRange(
        format.workId,
        workFormatId,
        buffer,
        rendered + 1,
        upTo,
      );
      await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.workFormat.update({
          where: { id: workFormatId },
          data: { previewPageCount: upTo, previewGeneratedAt: new Date() },
        }),
      );
      if (upTo >= totalPages) {
        this.complete.add(workFormatId);
      }
    } catch (error) {
      // Une extension qui échoue ne doit PAS faire passer le format en
      // `failed` : les pages déjà rendues restent parfaitement lisibles, et
      // marquer l'échec priverait le lecteur de l'aperçu qu'il avait.
      this.logger.error(
        `Extension de preview en échec pour le format ${workFormatId} (pages ${rendered + 1}-${upTo}).`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private async loadRenderableFormat(workFormatId: string) {
    const format = await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
      tx.workFormat.findUnique({
        where: { id: workFormatId },
        include: {
          files: {
            where: { fileType: 'full', isActive: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      }),
    );

    return !format || format.formatType !== 'pdf' ? null : format;
  }

  /** Rasterise et range les pages `from` à `to` incluses. */
  private async renderRange(
    workId: string,
    workFormatId: string,
    buffer: Buffer,
    from: number,
    to: number,
  ): Promise<void> {
    for (let pageNumber = from; pageNumber <= to; pageNumber += 1) {
      const rendered = await this.rasterizer.renderPage(buffer, pageNumber);
      const stored = await this.storage.storePrivate(
        rendered.buffer,
        `works/${workId}/formats/${workFormatId}/preview`,
        'webp',
      );

      await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.workPreviewPage.create({
          data: {
            workFormatId,
            pageNumber,
            storagePath: stored.storagePath,
            width: rendered.width,
            height: rendered.height,
          },
        }),
      );
    }
  }

  private async generate(workFormatId: string): Promise<void> {
    const format = await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
      tx.workFormat.findUnique({
        where: { id: workFormatId },
        include: {
          files: {
            where: { fileType: 'full', isActive: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      }),
    );

    if (!format || format.formatType !== 'pdf') {
      // Le papier n'a rien à prévisualiser en pages — jamais une erreur, juste
      // rien à faire.
      return;
    }

    const file = format.files[0];
    if (!file) {
      return;
    }

    await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
      tx.workFormat.update({
        where: { id: workFormatId },
        data: { previewStatus: PreviewStatus.pending, previewError: null },
      }),
    );

    try {
      const buffer = await this.storage.readPrivate(file.storagePath);
      const settings = await this.previewSettings.get();

      const totalPages = await this.rasterizer.pageCount(buffer);
      const pagesToRender = Math.min(totalPages, settings.maxRenderPages);

      // Un format re-téléversé peut déjà avoir des pages d'une version
      // précédente du fichier — jamais mélangées avec les nouvelles.
      await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.workPreviewPage.deleteMany({ where: { workFormatId } }),
      );

      this.complete.delete(workFormatId);
      await this.renderRange(
        format.workId,
        workFormatId,
        buffer,
        1,
        pagesToRender,
      );
      if (pagesToRender >= totalPages) {
        this.complete.add(workFormatId);
      }

      await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.workFormat.update({
          where: { id: workFormatId },
          data: {
            previewStatus: PreviewStatus.ready,
            previewPageCount: pagesToRender,
            previewGeneratedAt: new Date(),
          },
        }),
      );
    } catch (error) {
      this.logger.error(
        `Génération de preview en échec pour le format ${workFormatId}.`,
        error instanceof Error ? error.stack : undefined,
      );
      await this.prisma.withRlsContext(SYSTEM_CONTEXT, (tx) =>
        tx.workFormat.update({
          where: { id: workFormatId },
          data: {
            previewStatus: PreviewStatus.failed,
            previewError:
              error instanceof Error ? error.message : String(error),
          },
        }),
      );
    }
  }
}
