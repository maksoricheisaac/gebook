import type {
  AccessStatus,
  DeliveryType,
  FormatType,
} from '@prisma-client/enums';

/**
 * Vue d'une entrée de bibliothèque.
 *
 * `storagePath` et `storedName` n'y figurent pas et n'y figureront jamais :
 * connaître l'emplacement d'un fichier privé ne sert à rien au navigateur, qui
 * passe forcément par la route de téléchargement contrôlée (règle n° 19).
 */
export interface LibraryEntryResponse {
  id: string;
  accessStatus: AccessStatus;
  grantedAt: string;
  expiresAt: string | null;
  workTitle: string;
  workSlug: string;
  authorName: string;
  coverPath: string | null;
  formatType: FormatType;
  deliveryType: DeliveryType;
  /** Faux tant qu'aucun fichier actif n'a été téléversé pour ce format. */
  isDownloadable: boolean;
  downloadCount: number;
  /** `null` lorsque les téléchargements sont illimités. */
  downloadLimit: number | null;
}

export interface DownloadableFile {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}

/**
 * Une ligne de l'écran « Mes téléchargements » : un ouvrage possédé, son
 * fichier, et la dernière fois qu'il a été obtenu.
 *
 * N'expose jamais les traces d'audit de la table `downloads` — `ipAddress`,
 * `userAgent`, `downloadTokenHash` — ni l'emplacement du fichier : savoir *où*
 * il est stocké ne sert à rien au navigateur, qui passe de toute façon par la
 * route de téléchargement contrôlée (règle n° 19).
 *
 * Ne rend pas non plus l'historique détaillé : l'écran montre **le dernier**
 * téléchargement, pas la liste. Rendre les vingt derniers par ouvrage
 * multiplierait la charge pour une seule colonne.
 */
export interface LibraryDownloadResponse {
  /** Même identifiant que `GET /library` — c'est lui qui ouvre le fichier. */
  libraryId: string;
  workTitle: string;
  workSlug: string;
  authorName: string;
  coverPath: string | null;
  formatType: FormatType;
  /** Taille du fichier actif en octets, `null` si elle n'a pas été renseignée. */
  fileSize: number | null;
  /** Dernier téléchargement, ou `null` pour « Jamais téléchargé ». */
  lastDownloadedAt: string | null;
  downloadCount: number;
  downloadLimit: number | null;
  /** Le lecteur peut-il obtenir le fichier maintenant ? */
  isDownloadable: boolean;
}
