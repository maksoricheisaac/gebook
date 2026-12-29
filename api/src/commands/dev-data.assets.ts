/**
 * Fabrique les fichiers du jeu de données de développement : couvertures,
 * portraits d'auteur et fichiers PDF.
 *
 * Pourquoi fabriquer plutôt que livrer des images dans le dépôt : une
 * couverture par ouvrage, un portrait par auteur, c'est une douzaine de
 * binaires à versionner pour des données qui ne servent qu'en local. Les
 * dessiner à l'exécution coûte quelques dizaines de millisecondes et garde le
 * dépôt propre.
 *
 * Ce que ces fichiers sont, et ce qu'ils ne sont pas. Les couvertures sont de
 * vraies images WebP et les PDF de vrais PDF — ils traversent donc le pilote
 * de stockage, le contrôleur de fichiers publics et la route de
 * téléchargement exactement comme un téléversement réel, ce qui est tout
 * l'intérêt. Mais ce ne sont pas des ouvrages : chaque couverture porte la
 * mention « édition de développement » et chaque page de PDF dit en toutes
 * lettres qu'elle ne contient pas le livre. Un jeu de données de
 * développement n'a pas à pouvoir se faire passer pour un catalogue réel, ni
 * sur une capture d'écran, ni dans un fichier téléchargé.
 *
 * Les portraits sont des monogrammes, jamais des visages : fabriquer de faux
 * portraits de personnes qui n'existent pas serait exactement le genre
 * d'image qu'on finit par retrouver ailleurs qu'en développement.
 */
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';

/**
 * Couleurs de la charte GeBook (navy, vert, jaune, rouge, neutres). Six
 * combinaisons pour que deux ouvrages voisins dans une grille ne se
 * ressemblent pas — un catalogue de démonstration où toutes les couvertures
 * sont identiques ne permet de contrôler aucune mise en page.
 */
const COVER_PALETTES: readonly {
  background: string;
  ink: string;
  accent: string;
}[] = [
  { background: '#042A56', ink: '#FFFFFF', accent: '#FDBB19' },
  { background: '#0C8143', ink: '#FFFFFF', accent: '#FDBB19' },
  { background: '#252B33', ink: '#FAFAF8', accent: '#0C8143' },
  { background: '#CF1820', ink: '#FFFFFF', accent: '#FDBB19' },
  { background: '#FAFAF8', ink: '#042A56', accent: '#CF1820' },
  { background: '#FDBB19', ink: '#042A56', accent: '#042A56' },
];

/** Proportion d'une couverture de livre, reprise de `rounded-cover` côté web. */
const COVER_WIDTH = 1200;
const COVER_HEIGHT = 1800;
const PORTRAIT_SIZE = 900;

/**
 * Police à empattements pour les titres, sans empattements pour le reste —
 * la direction artistique « Premium Editorial » de la maquette. Les familles
 * sont données en cascade : `@napi-rs/canvas` charge les polices du système,
 * qui ne sont pas les mêmes sous Windows, macOS et Linux.
 */
const TITLE_FONT = '"Georgia", "Times New Roman", "DejaVu Serif", serif';
const LABEL_FONT = '"Segoe UI", "Helvetica Neue", "DejaVu Sans", sans-serif';

function wrapText(
  context: SKRSContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let current = '';

  for (const word of text.split(/\s+/)) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (context.measureText(candidate).width <= maxWidth || current === '') {
      current = candidate;
      continue;
    }
    lines.push(current);
    current = word;
  }

  if (current !== '') {
    lines.push(current);
  }

  return lines;
}

/**
 * Couverture d'un ouvrage. `paletteIndex` est l'index de l'ouvrage dans le
 * jeu de données : deux ouvrages consécutifs reçoivent donc deux palettes
 * différentes, sans tirage aléatoire — relancer la commande redessine les
 * mêmes couvertures.
 */
export async function renderCover(
  title: string,
  authorName: string,
  paletteIndex: number,
): Promise<Buffer> {
  const palette = COVER_PALETTES[paletteIndex % COVER_PALETTES.length];
  const canvas = createCanvas(COVER_WIDTH, COVER_HEIGHT);
  const context = canvas.getContext('2d');

  context.fillStyle = palette.background;
  context.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);

  // Bandeau haut et filet bas : deux repères qui donnent à la vignette une
  // structure reconnaissable même réduite à 120 px de large dans une grille.
  context.fillStyle = palette.accent;
  context.fillRect(0, 0, COVER_WIDTH, 24);
  context.fillRect(140, 1340, 300, 6);

  context.textBaseline = 'alphabetic';
  context.fillStyle = palette.ink;
  context.font = `bold 104px ${TITLE_FONT}`;

  const lines = wrapText(context, title, COVER_WIDTH - 280);
  let y = 1150 - (lines.length - 1) * 124;
  for (const line of lines) {
    context.fillText(line, 140, y);
    y += 124;
  }

  context.fillStyle = palette.accent;
  context.font = `600 52px ${LABEL_FONT}`;
  context.fillText(authorName.toUpperCase(), 140, 1430);

  context.fillStyle = palette.ink;
  context.globalAlpha = 0.72;
  context.font = `600 40px ${LABEL_FONT}`;
  context.fillText('GeBook', 140, 1660);

  // Mention discrète mais lisible : une capture d'écran de ce catalogue ne
  // doit jamais pouvoir être prise pour celle d'un catalogue réel.
  context.globalAlpha = 0.6;
  context.font = `500 30px ${LABEL_FONT}`;
  context.fillText('ÉDITION DE DÉVELOPPEMENT', 140, 1716);
  context.globalAlpha = 1;

  return canvas.encode('webp');
}

/** Initiales d'un nom, au plus deux lettres (« Clarisse Mabiala » → « CM »). */
function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/** Monogramme d'auteur — jamais un visage, voir l'en-tête de ce fichier. */
export async function renderPortrait(
  name: string,
  paletteIndex: number,
): Promise<Buffer> {
  const palette = COVER_PALETTES[paletteIndex % COVER_PALETTES.length];
  const canvas = createCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
  const context = canvas.getContext('2d');

  context.fillStyle = palette.background;
  context.fillRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

  context.strokeStyle = palette.accent;
  context.lineWidth = 10;
  context.beginPath();
  context.arc(PORTRAIT_SIZE / 2, PORTRAIT_SIZE / 2, 330, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = palette.ink;
  context.font = `bold 300px ${TITLE_FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(initialsOf(name), PORTRAIT_SIZE / 2, PORTRAIT_SIZE / 2 + 12);

  return canvas.encode('webp');
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

/**
 * Échappement d'une chaîne littérale PDF : parenthèses et antislash sont les
 * trois seuls caractères qui changent le sens du flux de contenu.
 */
function escapePdfText(value: string): string {
  return value.replace(/[\\()]/g, (character) => `\\${character}`);
}

function contentStream(
  lines: readonly { text: string; size: number }[],
): string {
  let y = 760;
  let stream = 'BT\n';
  for (const line of lines) {
    stream += `/F1 ${line.size} Tf\n1 0 0 1 72 ${y} Tm\n(${escapePdfText(line.text)}) Tj\n`;
    y -= line.size + 18;
  }
  return `${stream}ET\n`;
}

/**
 * Écrit un PDF minimal mais parfaitement valide : catalogue, arbre de pages,
 * une police Type 1 standard (Helvetica, jamais embarquée par définition),
 * un flux de contenu par page, table `xref` et `trailer`.
 *
 * Pas de bibliothèque tierce : ajouter une dépendance de production pour
 * fabriquer des fichiers de développement serait le prix fort pour le mauvais
 * problème. Le format est stable depuis 1993 et tient en une cinquantaine de
 * lignes tant qu'on se contente de texte.
 *
 * Encodage `latin1` d'un bout à l'autre : `/WinAnsiEncoding` fait correspondre
 * un octet à un caractère, les accents français passent donc tels quels — ce
 * qui ne serait pas vrai en UTF-8.
 */
export function buildDevPdf(
  title: string,
  authorName: string,
  pageCount: number,
): Buffer {
  const objects: string[] = [];
  const pageObjectIds: number[] = [];

  // 1 = catalogue, 2 = arbre de pages, 3 = police. Les pages et leurs flux
  // suivent, deux objets par page.
  const firstPageId = 4;
  for (let page = 0; page < pageCount; page += 1) {
    pageObjectIds.push(firstPageId + page * 2);
  }

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] =
    `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] ` +
    `/Count ${pageCount} >>`;
  objects[3] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';

  for (let page = 0; page < pageCount; page += 1) {
    const pageId = pageObjectIds[page];
    const streamId = pageId + 1;
    const body = contentStream([
      { text: title, size: 22 },
      { text: authorName, size: 14 },
      { text: '', size: 10 },
      { text: 'Fichier de developpement GeBook.', size: 12 },
      {
        text: "Ce PDF ne contient pas l'ouvrage : il existe pour que le",
        size: 12,
      },
      {
        // Apostrophe droite, et non typographique : `/WinAnsiEncoding` ne
        // connaît pas U+2019, qui ressortirait en caractère vide.
        text: "telechargement, les droits d'acces et la bibliotheque",
        size: 12,
      },
      { text: 'puissent etre eprouves en local.', size: 12 },
      { text: '', size: 10 },
      { text: `Page ${page + 1} sur ${pageCount}`, size: 11 },
    ]);

    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`;
    objects[streamId] =
      `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}endstream`;
  }

  const total = objects.length;
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];

  for (let id = 1; id < total; id += 1) {
    offsets[id] = Buffer.byteLength(pdf, 'latin1');
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let id = 1; id < total; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}
