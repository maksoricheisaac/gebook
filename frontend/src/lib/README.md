# Organisation de `src/lib/`

Chaque fichier est rangé selon sa frontière d'exécution :

- `api/` — Clients HTTP navigateur (`"use client"`, appels vers `/api/*`).
- `actions/` — Server Actions Next.js (`"use server"`).
- `server/` — Lecture serveur uniquement (`next/headers`, `cookies()`, `apiFetch`). **Ne jamais importer depuis un composant client.**
- `shared/` — Types API centralisés (`api-types.ts`), schémas et constantes isomorphes sans I/O ni JSX.
- `utils/` — Utilitaires purs (formatage, slug, texte riche, image).
