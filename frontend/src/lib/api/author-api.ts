"use client";

import { BrowserApiError, browserFetch } from "./browser-api";

/**
 * Client HTTP de l'espace auteur, côté navigateur.
 *
 * Passe par `/api/author/*` (voir `app/api/author/[...path]/route.ts`), le
 * relais qui porte le cookie de session jusqu'à `/authors/me/...`.
 */
export class AuthorApiError extends BrowserApiError {
  constructor(statusCode: number, message: string) {
    super(statusCode, message);
    this.name = "AuthorApiError";
  }
}

export function authorFetch<T>(path: string): Promise<T> {
  return browserFetch<T>(
    "/api/author",
    path,
    { method: "GET" },
    (statusCode, message) => new AuthorApiError(statusCode, message),
  );
}
