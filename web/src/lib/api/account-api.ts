"use client";

import { BrowserApiError, browserFetch } from "./browser-api";

/**
 * Client HTTP des routes de compte, côté navigateur.
 *
 * Passe par `/api/account/*` — le relais vers `AuthController` (`/auth/me`,
 * `/auth/me/password`, `/auth/me/2fa*`), qui n'est pas scopé au back-office.
 */
export class AccountApiError extends BrowserApiError {
  constructor(message: string, fieldErrors: Record<string, string[]> = {}) {
    super(400, message, fieldErrors);
    this.name = "AccountApiError";
  }
}

export interface AccountFetchOptions {
  /** `GET` depuis l'ajout de la section « Sécurité du compte » (`/auth/me/2fa`). */
  method?: "GET" | "PATCH" | "POST";
  body?: unknown;
}

export function accountFetch<T>(
  path: string,
  options: AccountFetchOptions = {},
): Promise<T> {
  const { method = "PATCH", body } = options;
  return browserFetch<T>(
    "/api/account",
    path,
    { method, body },
    (_statusCode, message, fieldErrors) => new AccountApiError(message, fieldErrors),
  );
}
