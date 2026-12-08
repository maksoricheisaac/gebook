import type { FileType } from '@prisma-client/enums';

/** Ce que l'admin voit d'un fichier téléversé : jamais son chemin de stockage. */
export interface WorkFileSummary {
  id: string;
  fileType: FileType;
  originalName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  checksum: string | null;
  isActive: boolean;
  createdAt: Date;
}

/** Ce qu'il faut pour diffuser un fichier — jamais renvoyé tel quel au client, voir `sendInline`. */
export interface FilePreview {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}

export interface AdminWorkStats {
  total: number;
  published: number;
  submitted: number;
  draft: number;
}

/** Ligne de la liste de curation « à la une » — voir `AdminFeaturedWorksService.listFeaturable`. */
export interface FeaturableWork {
  id: string;
  title: string;
  slug: string;
  coverPath: string | null;
  featured: boolean;
  featuredRank: number | null;
  publishedAt: Date | null;
  author: { penName: string };
  tenant: { name: string };
}
