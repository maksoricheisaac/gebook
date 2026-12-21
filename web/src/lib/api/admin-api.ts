"use client";

import { BrowserApiError, browserFetch, type BrowserFetchOptions } from "./browser-api";

/**
 * Client HTTP du back-office, côté navigateur.
 *
 * Passe systématiquement par `/api/admin/*`, le relais Next.js qui porte le
 * cookie de session jusqu'à l'API (voir `app/api/admin/[...path]/route.ts`) —
 * jamais directement vers `NEXT_PUBLIC_API_URL`, qui ne verrait qu'un visiteur
 * anonyme.
 */
export class AdminApiError extends BrowserApiError {
  constructor(
    statusCode: number,
    message: string,
    fieldErrors: Record<string, string[]> = {},
  ) {
    super(statusCode, message, fieldErrors);
    this.name = "AdminApiError";
  }
}

export type AdminFetchOptions = BrowserFetchOptions;

export function adminFetch<T>(path: string, options: AdminFetchOptions = {}): Promise<T> {
  return browserFetch<T>(
    "/api/admin",
    path,
    options,
    (statusCode, message, fieldErrors) =>
      new AdminApiError(statusCode, message, fieldErrors),
  );
}

/** Extrait un message lisible depuis une erreur API admin. */
export function adminErrorMessage(
  error: unknown,
  fallback = "Une erreur est survenue. Veuillez réessayer.",
): string {
  return error instanceof AdminApiError ? error.message : fallback;
}
