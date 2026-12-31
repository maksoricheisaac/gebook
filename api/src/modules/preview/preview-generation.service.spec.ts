import { PreviewGenerationService } from './preview-generation.service';

/**
 * Extension de l'aperçu au-delà du plafond de rendu.
 *
 * Un ouvrage acheté n'a pas de plafond de pages consultables, mais seules
 * `maxRenderPages` pages ont été rasterisées au téléversement. Ce que ces
 * épreuves tiennent :
 *
 * - l'extension **ajoute** à la suite, elle ne re-rend jamais depuis la page 1
 *   (ce serait refaire tout le travail à chaque ouverture, et faire doublon
 *   dans `work_preview_pages`) ;
 * - elle avance par tranches d'au plus `maxRenderPages` — le brief §6
 *   interdit la conversion illimitée, y compris pour un mode « illimité » ;
 * - un échec de l'extension ne fait PAS passer le format en `failed` : les
 *   pages déjà rendues restent lisibles, et un lecteur qui en avait soixante
 *   ne doit pas se retrouver avec zéro ;
 * - une fois toutes les pages rendues, elle ne relit plus le PDF.
 */

interface FormatRow {
  id: string;
  workId: string;
  formatType: string;
  previewPageCount: number | null;
  files: { storagePath: string }[];
}

function harness(
  format: FormatRow,
  pdfPageCount: number,
  options: { maxRenderPages?: number; failOnPage?: number } = {},
) {
  const created: number[] = [];
  const updates: Record<string, unknown>[] = [];
  let pdfReads = 0;

  const prisma = {
    withRlsContext: (_ctx: unknown, callback: (tx: unknown) => unknown) =>
      callback({
        workFormat: {
          findUnique: () => Promise.resolve(format),
          update: ({ data }: { data: Record<string, unknown> }) => {
            updates.push(data);
            return Promise.resolve(format);
          },
        },
        workPreviewPage: {
          create: ({ data }: { data: { pageNumber: number } }) => {
            created.push(data.pageNumber);
            return Promise.resolve(data);
          },
          deleteMany: () => Promise.resolve({ count: 0 }),
        },
      }),
  };

  const rasterizer = {
    pageCount: () => Promise.resolve(pdfPageCount),
    renderPage: (_buffer: Buffer, pageNumber: number) => {
      if (options.failOnPage === pageNumber) {
        return Promise.reject(new Error('page illisible'));
      }
      return Promise.resolve({
        buffer: Buffer.from(''),
        width: 800,
        height: 1200,
      });
    },
  };

  const storage = {
    readPrivate: () => {
      pdfReads += 1;
      return Promise.resolve(Buffer.from('%PDF'));
    },
    storePrivate: () => Promise.resolve({ storagePath: 'p' }),
  };

  const previewSettings = {
    get: () =>
      Promise.resolve({
        enabled: true,
        maxPagesPublic: 3,
        maxPagesReader: 5,
        watermarkEnabled: true,
        maxRenderPages: options.maxRenderPages ?? 60,
      }),
  };

  const service = new PreviewGenerationService(
    prisma as never,
    rasterizer,
    previewSettings as never,
    storage as never,
  );

  // `extendInBackground` est volontairement « fire-and-forget » : les
  // épreuves attendent la tâche plutôt que de deviner un délai.
  const run = async (): Promise<void> => {
    service.extendInBackground(format.id);
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
  };

  return { service, run, created, updates, pdfReads: () => pdfReads };
}

const format: FormatRow = {
  id: 'wf-1',
  workId: 'w-1',
  formatType: 'pdf',
  previewPageCount: 60,
  files: [{ storagePath: 'works/w-1/full.pdf' }],
};

describe('PreviewGenerationService.extendInBackground', () => {
  it('rend la tranche suivante sans jamais repartir de la première page', async () => {
    const h = harness(format, 300, { maxRenderPages: 60 });
    await h.run();

    expect(h.created[0]).toBe(61);
    expect(h.created.at(-1)).toBe(120);
    expect(h.created).toHaveLength(60);
  });

  it('avance par tranches bornées par maxRenderPages (brief §6)', async () => {
    const h = harness(format, 1000, { maxRenderPages: 60 });
    await h.run();

    expect(h.created).toHaveLength(60);
    expect(h.updates).toContainEqual(
      expect.objectContaining({ previewPageCount: 120 }),
    );
  });

  it("s'arrête au nombre réel de pages du PDF", async () => {
    const h = harness(format, 75, { maxRenderPages: 60 });
    await h.run();

    expect(h.created.at(-1)).toBe(75);
    expect(h.updates).toContainEqual(
      expect.objectContaining({ previewPageCount: 75 }),
    );
  });

  it('ne relit plus le PDF une fois toutes les pages rendues', async () => {
    const h = harness({ ...format, previewPageCount: 75 }, 75);
    await h.run();
    expect(h.pdfReads()).toBe(1);
    expect(h.created).toHaveLength(0);

    await h.run();
    // Le format est connu complet : aucune seconde lecture du fichier.
    expect(h.pdfReads()).toBe(1);
  });

  it("ne marque jamais le format en échec quand l'extension échoue", async () => {
    const h = harness(format, 300, { maxRenderPages: 60, failOnPage: 65 });
    await h.run();

    expect(h.updates.some((update) => update.previewStatus === 'failed')).toBe(
      false,
    );
    // Les pages déjà rendues restent celles annoncées : le compteur n'avance
    // pas sur une tranche incomplète.
    expect(h.updates.some((update) => update.previewPageCount === 120)).toBe(
      false,
    );
  });

  it("ignore un format qui n'a encore aucune page rendue", async () => {
    const h = harness({ ...format, previewPageCount: 0 }, 300);
    await h.run();

    expect(h.created).toHaveLength(0);
    expect(h.pdfReads()).toBe(0);
  });
});
