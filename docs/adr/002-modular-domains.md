# ADR-002 — Architecture modulaire par domaine métier (NestJS)

- **Statut** : Acceptée
- **Date** : 2026-11

## Contexte

Les entités du domaine (catalogue, commandes, paiements, commissions, reversements, locataires/espaces, bibliothèque) interagissent fortement tout en devant rester isolées et compréhensibles pour un développeur reprenant le projet.

## Décision

Le backend suit une architecture modulaire NestJS par domaine (`src/modules/<domaine>/`) sans découpage Clean Architecture/Hexagonale multi-couches généralisé. Chaque module :

1. Expose ses services publics via `exports` dans `*.module.ts` (ex. `ActivityLogModule` exporte `ActivityLogService` au lieu d'être réenregistré manuellement dans `providers`).
2. Garde ses types de réponse dans `dto/*.response.ts` afin d'éviter le couplage contrôleur → types internes d'un service.
3. Respecte une dépendance unidirectionnelle : `common/`, `config/` et `prisma/` ne dépendent jamais de `modules/*`.

## Conséquences

- **Positif** : faible barrière d'entrée, frontières d'encapsulation claires et vérifiables automatiquement (`dependency-cruiser`).
- **Compromis** : la logique métier reste colocalisée dans les services NestJS ; lorsqu'un service dépasse ~400-500 lignes, il est scindé par sous-responsabilité (`PaymentWebhookService`, `PaymentRefundService`, `AdminWorkFormatsService`, etc.).
