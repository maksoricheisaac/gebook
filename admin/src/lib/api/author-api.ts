"use client";

import { BrowserApiError, browserFetch } from "./browser-api";

/**
 * Client HTTP des routes de l'auteur connecté, côté navigateur.
 *
 * Passe par `/api/author/*` — le relais vers `AuthorRevenueController`
 * (`/authors/me/revenue`, `/sales`, `/sales/works`, `/sales/timeseries`), qui
 * n'est pas scopé au back-office et n'a donc pas sa place derrière
 * `/api/admin`.
 */
export class AuthorApiError extends BrowserApiError {
  constructor(
    statusCode: number,
    message: string,
    fieldErrors: Record<string, string[]> = {},
  ) {
    super(statusCode, message, fieldErrors);
    this.name = "AuthorApiError";
  }
}

export function authorFetch<T>(path: string): Promise<T> {
  return browserFetch<T>(
    "/api/author",
    path,
    {},
    (statusCode, message, fieldErrors) =>
      new AuthorApiError(statusCode, message, fieldErrors),
  );
}
