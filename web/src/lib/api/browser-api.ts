"use client";

/**
 * Socle partagé par les clients HTTP navigateur (`admin-api`, `account-api`,
 * `author-api`), qui passent tous par un relais Next.js (`/api/*`) afin que le
 * cookie de session `httpOnly` soit joint côté serveur.
 */
export class BrowserApiError extends Error {
  readonly statusCode: number;
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    statusCode: number,
    message: string,
    fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "BrowserApiError";
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

export interface BrowserFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** Corps déjà prêt à l'envoi (téléversement) : pas de sérialisation JSON. */
  formData?: FormData;
}

export async function browserFetch<T>(
  basePath: string,
  path: string,
  options: BrowserFetchOptions = {},
  createError: (
    statusCode: number,
    message: string,
    fieldErrors: Record<string, string[]>,
  ) => Error = (statusCode, message, fieldErrors) =>
    new BrowserApiError(statusCode, message, fieldErrors),
): Promise<T> {
  const { method = "GET", body, formData } = options;
  const hasJsonBody = body !== undefined && !formData;

  const response = await fetch(`${basePath}${path}`, {
    method,
    headers: formData
      ? undefined
      : hasJsonBody || method !== "GET"
        ? { "Content-Type": "application/json" }
        : undefined,
    body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      message?: string;
      errors?: Record<string, string[]>;
    };
    throw createError(
      response.status,
      payload.message ?? "Une erreur est survenue. Veuillez réessayer.",
      payload.errors ?? {},
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
