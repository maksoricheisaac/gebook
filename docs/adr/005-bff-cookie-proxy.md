# ADR-005 — Relais BFF Next.js pour le cookie de session httpOnly

- **Statut** : Acceptée
- **Date** : 2026-11

## Contexte

Le frontend Next.js et le backend NestJS peuvent être servis sur des origines distinctes (ex. `gebook.domain` et `api.gebook.domain`). Le jeton de session vit dans un cookie `httpOnly` posé côté serveur Next.js (`__Host-...` en production), inaccessible au JavaScript navigateur et non transmis directement par un `fetch` client cross-origin.

## Décision

Tous les appels authentifiés initiés depuis le navigateur passent par des Route Handlers Next.js (`/api/admin/[...path]`, `/api/account/[...path]`, `/api/author/[...path]`) factorisés dans `frontend/src/lib/server/bff-proxy.ts` (`proxyToApi`), qui :

1. Lisent le cookie de session et, pour `/api/admin/*`, `activeTenantId` côté serveur.
2. Retransmettent l'en-tête `Origin` navigateur afin de préserver la protection CSRF `OriginGuard`.
3. Transfèrent le corps des requêtes en streaming (`duplex: "half"`) sans mise en mémoire tampon des fichiers téléversés.

## Conséquences

- **Positif** : aucune exposition du jeton au JS client (XSS), support des origines séparées et empreinte mémoire stable lors des uploads.
- **Règle d'architecture** : les Server Components (`src/lib/server/*`) appellent directement `apiFetch`, mais les composants `"use client"` passent exclusivement par `src/lib/api/*` vers `/api/*`.
