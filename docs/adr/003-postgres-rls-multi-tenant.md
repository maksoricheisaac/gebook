# ADR-003 — Isolation multi-tenant par PostgreSQL Row-Level Security (RLS)

- **Statut** : Acceptée
- **Date** : 2026-10 (formalisée en ADR lors de l'audit)

## Contexte

GeBook héberge plusieurs espaces éditoriaux (auteurs indépendants, maisons d'édition, collectifs, organisations culturelles) dans une base PostgreSQL unique. Le filtrage applicatif manuel (`WHERE tenant_id = ...`) est sujet aux oublis sur de nouvelles requêtes.

## Décision

L'isolation des données par tenant repose sur PostgreSQL RLS activé au niveau schéma et appliqué via :

- Un rôle applicatif non-superuser (`docker/postgres/init/01-app-role.sh`) pour l'exécution de l'API.
- L'encapsulation systématique des requêtes tenant-scopées dans `PrismaService#withRlsContext` (qui injecte `SET LOCAL app.user_id`, `app.tenant_id`, `app.tenant_roles` via `buildRlsContext` typé par l'interface minimale `RlsUser`).
- `withSystemContext` réservé aux flux publics/webhooks/auth explicitement sans tenant.

## Conséquences

- **Positif** : protection défensive en profondeur au niveau SGBD même en cas d'oubli de clause `where`.
- **Contrainte opérationnelle** : les migrations Prisma s'exécutent avec un rôle privilégié, tandis que le runtime API doit **toujours** utiliser le rôle applicatif non-bypassRLS.
