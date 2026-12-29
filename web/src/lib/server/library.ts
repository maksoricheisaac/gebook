import { cookies } from "next/headers";
import { apiFetch } from "@/src/lib/server/api";
import type { Paginated } from "@gebook/shared/domain/api-types";
import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";

/*
 * Bibliothèque du lecteur, côté serveur.
 *
 * Même raisonnement que `orders.ts` : un Server Component ne reçoit aucun cookie
 * de navigateur automatiquement, il faut le relire ici et le retransmettre à
 * l'API à chaque appel.
 *
 * Le fichier lui-même ne transite jamais par ce module : il passe par le relais
 * `app/api/library/[id]/download`, seul endroit où le flux est retransmis.
 */

export interface LibraryEntry {
  id: string;
  accessStatus: "active" | "revoked" | "expired";
  grantedAt: string;
  expiresAt: string | null;
  workTitle: string;
  workSlug: string;
  authorName: string;
  coverPath: string | null;
  formatType: string;
  deliveryType: string;
  isDownloadable: boolean;
  downloadCount: number;
  /** `null` lorsque les téléchargements sont illimités. */
  downloadLimit: number | null;
}

/** Vrai si le lecteur peut réellement obtenir le fichier maintenant. */
export function canDownload(entry: LibraryEntry): boolean {
  return (
    entry.accessStatus === "active" &&
    entry.isDownloadable &&
    (entry.downloadLimit === null || entry.downloadCount < entry.downloadLimit)
  );
}

/**
 * Raison pour laquelle le téléchargement n'est pas proposé. `null` s'il l'est.
 * Le texte reprend la formulation de l'API plutôt que d'en inventer une autre.
 */
export function unavailableReason(entry: LibraryEntry): string | null {
  if (entry.accessStatus === "revoked") {
    return "Votre accès à cet ouvrage a été révoqué.";
  }
  if (entry.accessStatus === "expired") {
    return "Votre accès à cet ouvrage a expiré.";
  }
  if (!entry.isDownloadable) {
    return "Le fichier n’est pas encore disponible. Il le sera dès que l’éditeur l’aura déposé.";
  }
  if (entry.downloadLimit !== null && entry.downloadCount >= entry.downloadLimit) {
    return `Vous avez atteint la limite de ${entry.downloadLimit} téléchargements pour cet ouvrage.`;
  }
  return null;
}

export async function fetchMyLibrary(
  page = 1,
  /** `ListLibraryQuery` plafonne à 50 côté API : au-delà, la requête est refusée. */
  perPage?: number,
): Promise<Paginated<LibraryEntry>> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  return apiFetch<Paginated<LibraryEntry>>("/library", {
    query: { page, ...(perPage ? { perPage } : {}) },
    headers: token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {},
    // Statut d'accès et compteur de téléchargements : jamais mis en cache.
    revalidate: 0,
  });
}

/**
 * Clé de rapprochement entre une ligne de commande et une entrée de
 * bibliothèque.
 *
 * Le rapprochement se fait sur le titre et le format, faute de mieux :
 * `GET /library` n'expose ni `workFormatId` ni la ligne de commande d'origine
 * (`LibraryEntryResponse`). C'est une limite documentée, pas une approximation
 * de confort — et elle ne porte jamais sur le fait qu'un paiement a eu lieu,
 * seulement sur l'énumération des titres concernés.
 */
export function libraryKey(workTitle: string, formatType: string): string {
  return `${workTitle}\u0000${formatType}`;
}

/**
 * La bibliothèque du lecteur indexée par `libraryKey()`, ou `null` si elle n'a
 * pas pu être lue.
 *
 * `null` est une réponse à part entière et doit le rester : une panne de lecture
 * ne doit ni faire échouer la page qui s'en sert, ni laisser croire qu'un accès
 * est absent alors qu'il n'a simplement pas pu être vérifié.
 */
export async function fetchLibraryIndex(): Promise<Map<string, LibraryEntry> | null> {
  try {
    const library = await fetchMyLibrary(1, 50);
    return new Map(
      library.data
        .filter((entry) => entry.accessStatus === "active")
        .map((entry) => [libraryKey(entry.workTitle, entry.formatType), entry]),
    );
  } catch {
    return null;
  }
}

/**
 * Une ligne de l'historique de téléchargement (`LibraryDownloadResponse`).
 *
 * Ce n'est pas la table `downloads` : l'API renvoie une ligne par accès de la
 * bibliothèque, avec la date du dernier téléchargement — `null` tant que le
 * lecteur n'a jamais récupéré le fichier. Le chemin de stockage, l'adresse IP
 * et l'agent du navigateur conservés à des fins d'audit ne sortent pas de l'API.
 */
export interface LibraryDownload {
  libraryId: string;
  workTitle: string;
  workSlug: string;
  authorName: string;
  coverPath: string | null;
  formatType: string;
  /** Taille du fichier en octets, `null` si elle n'a pas été enregistrée. */
  fileSize: number | null;
  /** `null` si le fichier n'a jamais été téléchargé. */
  lastDownloadedAt: string | null;
  downloadCount: number;
  /** `null` lorsque les téléchargements sont illimités. */
  downloadLimit: number | null;
  isDownloadable: boolean;
}

export async function fetchMyDownloads(
  page = 1,
  /** `ListDownloadsQuery` plafonne à 50 côté API : au-delà, la requête est refusée. */
  perPage?: number,
): Promise<Paginated<LibraryDownload>> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  return apiFetch<Paginated<LibraryDownload>>("/library/downloads", {
    query: { page, ...(perPage ? { perPage } : {}) },
    headers: token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : {},
    // Le compteur bouge à chaque téléchargement : jamais mis en cache.
    revalidate: 0,
  });
}
