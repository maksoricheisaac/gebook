# Documentation GeBook — index

Ce fichier existe pour répondre à une seule question : **quel document fait foi ?**

Avant lui, `docs/` contenait 366 Ko de rapports qui se recouvraient, dont quatre
figés depuis août-septembre 2026, sans rien pour distinguer l'actuel du périmé.
De la documentation périmée est plus nuisible qu'absente : elle est lue, crue, et
fait prendre de mauvaises décisions.

**Règle** : tout document à la racine de `docs/` est tenu à jour. Tout document
sous [`history/`](history/) est un instantané daté, conservé pour la trace, et
peut contredire le code actuel.

## Pour démarrer

Le [`README.md`](../README.md) à la racine du dépôt est le point d'entrée :
prérequis, installation, démarrage du backend et du frontend, tests, build,
conventions et règles de sécurité non négociables.

## Documents vivants

| Document | Ce qu'il couvre | À lire quand |
|---|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Comment les données circulent, qui dépend de qui, et **où ajouter une fonctionnalité**. Le document à lire avant de toucher au code. | Vous arrivez sur le projet, ou vous ajoutez quoi que ce soit. |
| [`DEPLOYMENT.md`](DEPLOYMENT.md) | Les deux piles Docker Compose : production (Dokploy) et staging. | Vous déployez, ou vous changez quelque chose au `docker-compose`. |
| [`ADMIN_SEPARATION.md`](ADMIN_SEPARATION.md) | Le back-office comme application Next.js indépendante (`admin/`, `admin.gebook.org`) : cloisonnement de la session, ce qui protège réellement l'administration, le code métier partagé (`@gebook/shared`) et ce qui reste volontairement dupliqué, et **l'ordre de bascule** depuis l'ancien groupe de routes, désormais retiré. | Vous touchez au back-office, ou vous le déployez. |
| [`STORAGE_R2_SETUP.md`](STORAGE_R2_SETUP.md) | Cloudflare R2, pilote de stockage **par défaut** des piles Docker. Sans ses quatre identifiants, le conteneur `backend` refuse de démarrer. | Vous montez un environnement, ou un téléversement échoue. |
| [`SASPAY.md`](SASPAY.md) | SasPay, seul prestataire de paiement de la plateforme (encaissement, reversement, webhooks signés), et son insertion dans `PaymentsController → PaymentsService → PaymentDriver`. | Vous touchez aux paiements. |
| [`AUDIT_V2_MULTI_TENANT.md`](AUDIT_V2_MULTI_TENANT.md) | Le **pourquoi** du modèle multi-tenant : écart avec le brief V2, modèle retenu, plan par phases. Cité par les migrations RLS et par `schema.prisma`. | Vous travaillez sur les tenants, les rôles ou les policies RLS. |
| [`GEBOOK_PROJECT_STATUS.md`](GEBOOK_PROJECT_STATUS.md) | L'état d'avancement fonctionnel du projet. **Document d'état de référence** (dernière mise à jour : 14 octobre 2026). | Vous voulez savoir ce qui est fait et ce qui reste. |

## Audits

Sous [`../reports/`](../reports/), en lecture seule — aucun ne modifie le code :

| Rapport | Axe | Date |
|---|---|---|
| [`software-engineering-audit.md`](../reports/software-engineering-audit.md) | **Exactitude** : flux de paiement, commandes, commissions. 0 constat P0, 5 P1 dont 4 reproduits par preuve de concept. | 16 octobre 2026 |
| [`critical-flows-analysis.md`](../reports/critical-flows-analysis.md) | Analyse détaillée des flux critiques, en appui du précédent. | 16 octobre 2026 |
| [`remediation-roadmap.md`](../reports/remediation-roadmap.md) | Plan de remédiation issu de ces deux rapports. | 16 octobre 2026 |
| [`architecture-audit.md`](../reports/architecture-audit.md) | **Structure** : architecture, responsabilités, conventions, documentation, préparation au déploiement, fondations de test. Sa section J journalise les corrections appliquées. | 21–24 novembre 2026 |

## Instantanés archivés

[`history/`](history/) — journaux d'avancement non maintenus, conservés pour
retrouver le raisonnement d'une décision passée. Chacun porte un en-tête
rappelant sa date et son statut.

| Document | Instantané du |
|---|---|
| [`history/GEBOOK_PROGRESS.md`](history/GEBOOK_PROGRESS.md) | 3 septembre 2026 |
| [`history/GEBOOK_CURRENT_STATE.md`](history/GEBOOK_CURRENT_STATE.md) | 3 septembre 2026 |
| [`history/PAYMENT_PLATFORM_PROGRESS.md`](history/PAYMENT_PLATFORM_PROGRESS.md) | 1er septembre 2026 |

## Décisions d'architecture (`adr/`) et API

- [`adr/`](adr/) — décisions structurantes documentées :
  - [`001-no-repository-layer.md`](adr/001-no-repository-layer.md)
  - [`002-modular-domains.md`](adr/002-modular-domains.md)
  - [`003-postgres-rls-multi-tenant.md`](adr/003-postgres-rls-multi-tenant.md)
  - [`004-payment-storage-drivers.md`](adr/004-payment-storage-drivers.md)
  - [`005-bff-cookie-proxy.md`](adr/005-bff-cookie-proxy.md)
- **Documentation OpenAPI / Swagger** — exposée localement sur `GET /docs`
  (et `/docs-json`) par `@nestjs/swagger` lorsque `NODE_ENV !== 'production'`.
