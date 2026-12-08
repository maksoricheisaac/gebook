# ADR-001 — Pas de couche `repositories/` au-dessus de Prisma

- **Statut** : Acceptée
- **Date** : 2026-11 (formalisée lors de l'audit architectural)

## Contexte

Dans certaines bases NestJS, chaque module duplique une couche `Repository` qui encapsule les appels ORM. Ce projet cible PostgreSQL exclusivement via Prisma 7, avec isolation multi-tenant assurée au niveau base par PostgreSQL Row-Level Security (RLS).

## Décision

Les services applicatifs (`*.service.ts`) injectent directement `PrismaService` (ou utilisent `prisma.withRlsContext(...)` / `prisma.withSystemContext(...)`) sans couche `repositories/` intermédiaire.

## Conséquences

- **Positif** : zéro code passe-plat à maintenir, accès complet au typage Prisma généré (`Prisma.TransactionClient`, sélections précises, requêtes agrégées) et visibilité immédiate des transactions RLS.
- **Limitation** : le couplage avec Prisma est assumé ; si une requête complexe dépasse ce qu'un service métier devrait porter, on extrait un module/service spécialisé (ex. `RevenueStatisticsService`) plutôt qu'un repository générique.
