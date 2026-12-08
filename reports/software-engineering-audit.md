# GeBook — Audit d'ingénierie logicielle

- **Date de l'audit** : 2026-10-16
- **Dépôt / branche / commit** : `develop` @ `2d26ebe` (« Merge branch 'feature/openpay-integration' »)
- **Nature** : audit **en lecture seule** du code applicatif + exécution de vérifications et de preuves de concept (PoC) sur une base PostgreSQL **jetable**. Aucun fichier applicatif n'a été modifié ; seuls `reports/` (rapports + PoC) ont été créés.
- **Documents associés** : [`critical-flows-analysis.md`](critical-flows-analysis.md), [`remediation-roadmap.md`](remediation-roadmap.md), PoC : [`poc/audit-poc.e2e-spec.ts`](poc/audit-poc.e2e-spec.ts).

> **Avertissement de lecture.** Ce rapport ne conclut **pas** que GeBook est « sécurisé » ou « prêt pour la production ». Il documente ce qu'un audit statique ciblé, 267 tests e2e existants, 298 tests unitaires et 8 PoC ont permis d'établir, et ce qui n'a pas pu être vérifié (§5).

---

## 0. Incident survenu pendant l'audit (à lire en premier)

**Mon exécution de la suite e2e existante a écrit des fichiers de test dans le bucket Cloudflare R2 réel.**
`backend/.env` (non versionné) contient `STORAGE_DRIVER=r2` avec des identifiants R2 et le bucket `gebook`. La suite e2e du dépôt ne surcharge pas le pilote de stockage ; je n'ai pas neutralisé cette variable lors de la première exécution complète. Les tests qui téléversent (`admin-catalog` : 5 appels `attach`, `library` : 2, `preview` : 2) ont donc envoyé jusqu'à ~9 petits fichiers synthétiques (couvertures, photos, PDF de test) vers ce bucket. Un test (`admin-catalog › crée un auteur et lui associe une photo valide`) a échoué pour cette raison précise (il cherche le fichier sur le disque local).
- **Base de données** : non touchée (les e2e ont tourné sur une base Docker jetable, port 55440 ; le PostgreSQL local sur 5432 n'a jamais été contacté).
- **E-mails** : non concernés (les 16 specs qui envoient des mails surchargent `MailService` ; `app` et `setup` n'en envoient pas).
- **Action corrective de ma part** : toutes les exécutions suivantes (PoC) ont été lancées avec `STORAGE_DRIVER=local`. Je n'ai **pas** tenté de nettoyer R2 (suppression sur un service externe = action à valider par vous). Les objets concernés se retrouvent sous les préfixes `public/` et `private/` du bucket, avec des noms aléatoires (UUID).
- **À faire de votre côté** : lister/supprimer les objets créés le 2026-10-16 vers 11:00 (heure locale) si le bucket est partagé avec un environnement réel. Voir aussi le constat F-14 (suite e2e non hermétique), qui est la cause racine.

---

## 1. Résumé exécutif

### Verdict factuel

GeBook est un code **nettement au-dessus de la moyenne** pour son stade : montants en `Decimal`, unités mineures entières pour le prestataire, webhooks enregistrés avant traitement avec contrainte d'unicité `(provider, eventId)`, garde atomique `updateMany` sur le paiement, `createMany` sans `skipDuplicates` pour les droits d'accès, `reader_library.order_item_id` unique, index unique partiel « un paiement en vol par commande/prestataire », réservation atomique des soldes de reversement, RLS PostgreSQL forcée (+ rôle applicatif sans `BYPASSRLS`), sessions hachées, OTP, Turnstile, throttling, appels réseau **hors** transactions SQL. TypeScript (`tsc`) et ESLint passent sans erreur ; 298 tests unitaires et 266/267 tests e2e passent.

**Mais** le modèle de défaillance du pipeline de paiement n'est pas fermé : les garanties d'atomicité protègent contre l'*incohérence partielle*, pas contre la **perte de la finalisation** (le prestataire a encaissé, GeBook n'a rien finalisé et ne le saura jamais seul). Cinq défauts P1 le démontrent, dont quatre reproduits par PoC.

### Chiffres (constats distincts)

| Gravité | Nombre | Dont reproduits par PoC |
|---|---|---|
| P0 — Critique | **0** | — |
| P1 — Élevé | **5** | 4 (F-01, F-02, F-03 ; F-05 en partie) |
| P2 — Moyen | **13** | 4 (F-06, F-07, F-09, F-10) + F-14 reproduit par exécution de la CI |
| P3 — Faible | **7** | 0 |
| **Total** | **25** | 8 (une preuve de concept par scénario) |

Aucun P0 : je n'ai trouvé aucun chemin non authentifié menant directement à un gain/perte financière important (la signature des webhooks / la re-vérification serveur-à-serveur est correcte ; `simulate` est interdit en production ; `fake.verify()` renvoie toujours `failed`).

### Réponses aux questions de l'énoncé (§10 de la mission)

| Question | Réponse |
|---|---|
| Peut-on débiter un utilisateur sans lui donner accès ? | **Oui** (le prestataire encaisse, GeBook ne finalise pas) : F-01, F-02, F-03, F-17. Il n'existe **pas de portefeuille interne** : le seul « débit » est le paiement externe. Le cas « débit local puis échec de l'accès » est, lui, correctement atomique (une seule transaction). |
| Un même achat peut-il être traité plusieurs fois ? | Non pour une même commande côté droits d'accès (unicité DB). **Oui** côté commandes : doublons de commande/d'achat du même livre sans idempotence (F-09). Le 2ᵉ paiement d'une commande déjà payée est *encaissé chez le prestataire mais jamais enregistré* (F-03). |
| Un même paiement peut-il générer plusieurs achats/droits ? | Non (garde atomique + unicités). Reproduit : les rejeux de webhook n'ajoutent rien. |
| Deux opérations simultanées peuvent-elles produire un solde incorrect ? | Pas de solde de portefeuille. Pour le solde auteur/tenant : la **réservation** est atomique, mais le remboursement n'ajuste pas un reversement déjà réservé (F-07), et reject/markPaid concurrents peuvent libérer des lignes payées (F-08, théorique). |
| Confirmations de paiement vérifiées et idempotentes ? | Vérifiées : **oui** (HMAC, ou re-lecture authentifiée chez le prestataire). Idempotentes : oui au sens « pas de double effet », mais **trop** : un événement dont le traitement a échoué est définitivement acquitté sans être traité (F-01). |
| Retrouve-t-on un état cohérent après crash ? | **Non automatiquement.** Il n'y a ni worker de réconciliation, ni outbox, ni job de balayage des paiements `pending`/`initialized`. Seule la page de paiement ouverte par le lecteur déclenche `syncStatus`. |
| Données d'un utilisateur/tenant accessibles par un autre ? | Aucune fuite trouvée dans le périmètre lu ; 17 suites e2e (dont `multi-tenant-rls`) passent. L'isolation repose fortement sur la RLS + le rôle sans `BYPASSRLS`, **non vérifié au démarrage** (F-23). |
| Les contraintes DB protègent-elles les invariants ? | Partiellement : montants ≥ 0, unicités d'idempotence, FK `RESTRICT`. **Manquent** : un seul paiement `successful` par commande, égalités de montants, journal financier immuable (F-13). |
| Les tests couvrent-ils concurrence et défaillance ? | **Non** : aucun test de concurrence réelle ni d'échec de finalisation dans la suite existante ; les PoC de cet audit sont les premiers (F-14). |
| Risques majeurs pour le lancement commercial ? | Voir §1.1. |

### 1.1 Les cinq risques les plus importants pour le lancement

1. **F-01 / F-02 / F-03 — argent encaissé sans accès ni trace** (paiement mobile money confirmé mais commande annulée/échouée/déjà payée, ou panne pendant la finalisation). Fréquent en Mobile Money (USSD asynchrone, timeouts).
2. **F-04 — aucun remboursement ni révocation d'accès possible avec un prestataire réel** (`supportsRefund=false` partout sauf `fake`), alors que les reversements aux auteurs reposent sur des lignes jamais annulables.
3. **F-05 — connexion sans mot de passe via OTP** (`/auth/login/otp/resend` + `/auth/login/otp`) protégée par un plafond contournable en rafale ; prise de compte ciblée plausible (y compris compte admin) sur quelques semaines.
4. **F-07/F-06 — remboursement et reversement non cohérents** : une vente remboursée peut être « payée » à l'auteur ; double remboursement concurrent (latent tant que seul `fake` rembourse).
5. **F-14/F-16 — aucune filet opérationnel** : CI e2e qui ne peut pas passer telle quelle, pas de sauvegardes documentées, pas de métriques/corrélation sur les échecs de paiement.

---

## 2. Architecture observée

```
                              Internet
                                  │
                    Caddy (docker/caddy) / Traefik (Dokploy)
                                  │
        ┌─────────────────────────┴───────────────────────────┐
        │ frontend  Next.js 16 (App Router, React 19)         │
        │  - Server Actions (login, achat, paiement)          │
        │  - routes proxy same-origin : /api/{admin,account,  │
        │    author,preview,media,library/[id]/download}      │
        │  - proxy.ts (ex-middleware) : présence du cookie    │
        └─────────────────────────┬───────────────────────────┘
                                  │ HTTP (cookie de session relayé)
        ┌─────────────────────────┴───────────────────────────┐
        │ backend  NestJS 11 + Prisma 7 (adapter-pg)          │
        │  Guards globaux : OriginGuard (CSRF), Throttler     │
        │  Modules : auth, tenants, catalog, orders, payments,│
        │   commissions, payouts, library, preview, files,    │
        │   mail, settings, setup, activity-log, health       │
        │  Drivers paiement : fake, cinetpay, feexpay,        │
        │   pawapay, openpay ; drivers payout (non câblés     │
        │   dans le flux manuel)                              │
        └───────┬───────────────┬──────────────┬──────────────┘
                │               │              │
        PostgreSQL 17     Cloudflare R2     SMTP / ClamAV /
        (RLS FORCE,       (ou disque local)  Turnstile / API
         rôle NOBYPASSRLS)                    prestataires
```

- **Versions** (package.json) : Node 22 (CI) / 24.15 (poste d'audit), NestJS ^11, Prisma ^7.9.1 (`@prisma/adapter-pg`), Next 16, PostgreSQL 17 (CI et image d'audit), pnpm 10.33. Deux projets pnpm indépendants (`backend/`, `frontend/`).
- **Modèle de données** (1 349 lignes de `schema.prisma`, 33 migrations) : multi-tenant (`Tenant`, `TenantMember`), catalogue (`Work`, `WorkFormat`, `WorkFile`), `Order`/`OrderItem` (instantanés de prix/titre), `Payment`/`PaymentEvent`, `ReaderLibrary` (droit d'accès, 1:1 avec `OrderItem`), `SaleDistribution` (commission figée), `Payout`/`PayoutEvent`, `CommissionRule`. **Pas de portefeuille, pas de table de mouvements (ledger)** : le « mouvement financier » est reconstituable à partir de `payments` + `sale_distributions` + `payouts`.
- **Intégrations** : CinetPay, FeexPay, PawaPay, OpenPay (pay-in), `fake` (dev) ; R2/local ; SMTP (nodemailer) ; Cloudflare Turnstile ; ClamAV (scan antivirus, stub en test).
- **AuthN/AuthZ** : sessions serveur opaques (hash SHA-256), cookie `__Host-` en prod, argon2, Turnstile sur register/login, OTP e-mail à chaque connexion, rôles globaux (`reader/author/admin`) + rôles par tenant, RLS PostgreSQL (`app.current_*` GUC posés par transaction).
- **Observabilité** : `Logger` Nest (JSON en prod) ; `activity_logs` métier ; pas de métriques, pas de tracing, pas d'identifiant de corrélation.
- **CI/CD** : `.gitlab-ci.yml` (lint, tsc, tests unitaires, `db:deploy`, e2e backend ; lint/tsc/build frontend). Déploiement manuel (Dokploy / docker compose).

---

## 3. Méthodologie et périmètre

1. Lecture ciblée de bout en bout : `orders.service`, `payments.service` (+ `order-status`, `rls-context`, `prisma.service`), `commissions.service`, `payouts.service`, `admin-payouts.service`, `library.service/controller`, `auth.*` (service, controller, OTP, throttle, session, guards), drivers CinetPay/OpenPay/Fake (+ extraits FeexPay/PawaPay), `main.ts`, `app.module.ts`, `schema.prisma` complet, migrations de contraintes/RLS, `.gitlab-ci.yml`, `docker-compose*.yml`, proxys Next.js, seed.
2. Exécution : `tsc --noEmit`, `eslint`, `jest` (unitaires), suite e2e complète (base jetable), 8 PoC.
3. Les constats portent un niveau de confiance : **Confirmé (PoC)**, **Confirmé (code)** = chemin d'exécution lu en entier sans reproduction, **Plausible** = dépend d'un comportement externe ou d'une concurrence non reproduite.

### Non inspecté ou non vérifié (voir aussi §5)

Lecture seulement partielle : `team.service`/invitations, `tenants.service`, `admin-works.service` (1 127 l.), `admin-authors.service`, `preview-*`, `upload-validator`/`virus-scan`, `commission.ts` (algorithmes d'arrondi lus via sa suite de tests, 428 l.), drivers FeexPay/PawaPay *payout*, `settings`, `contact`, la plupart du frontend (composants, Server Actions). Aucun test de charge. Aucune vérification des endpoints réels des prestataires (CinetPay, FeexPay, PawaPay, OpenPay) : leur comportement (ordre/doublon des notifications, délais, champs de montant/frais) est supposé d'après le code et les commentaires des pilotes.

---

## 4. Tableau des constats

| ID | Gravité | Catégorie | Titre | Confiance |
|---|---|---|---|---|
| **F-01** | P1 | Idempotence / fiabilité | Webhook dont le traitement échoue : la relance du prestataire est acquittée « 200 » sans être rejouée ; aucune réconciliation de fond | Confirmé (PoC-03) |
| **F-02** | P1 | Machine à états | Annulation locale (bouton visible) pendant un paiement en cours puis succès : argent encaissé, commande annulée, aucun accès ; idem échec A / succès B | Confirmé (PoC-01) |
| **F-03** | P1 | Intégrité financière | Deux tentatives de paiement réussies sur la même commande : la 2ᵉ est encaissée mais jamais enregistrée, événement bloqué | Confirmé (PoC-02) |
| **F-04** | P1 | Capacité métier / finance | Aucun chemin de remboursement ou de révocation d'accès avec un prestataire réel (`supportsRefund=false` hors `fake`) | Confirmé (code) |
| **F-05** | P1 | Sécurité (auth) | Connexion possible sans mot de passe via OTP (resend + verify) ; plafond de 5 essais contournable en rafale | Confirmé (PoC-08, probabilité d'exploitation estimée par calcul) |
| F-06 | P2 | Concurrence | Deux remboursements concurrents appellent deux fois le prestataire (garde TOCTOU hors transaction) | Confirmé (PoC-04, pilote `fake`) |
| F-07 | P2 | Intégrité financière | Remboursement après demande de retrait : la ligne reste rattachée au retrait, son montant n'est pas recalculé et `markPaid` écrase `cancelled` par `paid` | Confirmé (PoC-07) |
| F-08 | P2 | Concurrence | Machine à états des retraits en lecture-puis-écriture non conditionnelle (reject vs markPaid → fonds libérés *et* marqués payés) | Plausible (non reproduit) |
| F-09 | P2 | Idempotence | `POST /orders` sans clé d'idempotence ni contrôle de propriété : doublons de commandes et achat multiple du même livre | Confirmé (PoC-05) |
| F-10 | P2 | Règle métier | Stock physique contrôlé à la commande, jamais décrémenté : survente | Confirmé (PoC-06) |
| F-11 | P2 | Configuration prod | Prestataire `fake` actif et par défaut après `db:seed` ; pilote toujours enregistré en production | Confirmé (code) |
| F-12 | P2 | Disponibilité / sécurité | `POST /webhooks/:code` non authentifié : écriture d'un `payment_event` (JSON arbitraire) par requête + appel sortant authentifié vers le prestataire (OpenPay/FeexPay sans signature) | Confirmé (code) |
| F-13 | P2 | Contraintes DB | Invariants financiers non portés par la base (un seul paiement `successful`/commande, égalités de montants, immuabilité) ; lignes financières supprimables en contexte admin | Confirmé (code/migrations) |
| F-14 | P2 | Tests / CI | CI e2e sans `db:seed` (échec massif reproduit) ; suite non hermétique (lit le `.env` local, écrit sur R2) ; aucun test de concurrence/défaillance | Confirmé (exécution) |
| F-15 | P2 | Performance / disponibilité | Téléchargements : fichier entier en mémoire (≤100 Mo), limite de téléchargements non atomique | Confirmé (code) |
| F-16 | P2 | Exploitation | Pas de sauvegarde/restauration documentée, pas de métriques ni d'ID de corrélation sur les paiements | Confirmé (docs/code) |
| F-17 | P2 | Réconciliation | Montant notifié ≠ attendu : paiement clôturé « failed », aucune alerte, aucun processus de traitement manuel | Confirmé (code) |
| F-18 | P2 | Performance | Une transaction (donc un client du pool) par lecture via `withRlsContext` ; pool `pg` par défaut | Plausible |
| F-19 | P3 | Sécurité | Énumération de comptes à l'inscription (409 explicite) ; course `findUnique`/`create` → 500 | Confirmé (code) |
| F-20 | P3 | Sécurité | Proxys Next.js : repli `Origin = incomingUrl.origin` (affaiblit `OriginGuard`) ; pas de filtre `..` sur `/api/admin|account|author` | Confirmé (code) |
| F-21 | P3 | Scalabilité | Throttle des extraits en mémoire (non partagé entre instances) | Confirmé (code, documenté) |
| F-22 | P3 | Validation | `items[]` de commande non borné ; `syncStatus` sans limite dédiée (amplification vers le prestataire) ; `markPaid` : `providerReference` requis et collision unique → 500 | Confirmé (code) |
| F-23 | P3 | Défense en profondeur | Aucune vérification au démarrage que le rôle DB n'est ni superuser ni `BYPASSRLS` (RLS silencieusement inerte sinon) | Confirmé (code) |
| F-24 | P3 | Intégrité | Devise : `XAF` codée en dur (mails, reversements), `Order.currency` ignore `WorkFormat.currency`, devise jamais comparée au webhook | Confirmé (code) |
| F-25 | P3 | Cycle de vie des données | Un utilisateur ayant accepté des CGU ou demandé un retrait est non supprimable (FK `RESTRICT`) : pas de parcours d'anonymisation | Confirmé (échec de nettoyage PoC) |

> La classification P1 de F-05 repose sur une **estimation** (§F-05). Je ne présente pas la prise de compte comme démontrée.

---

## 5. Résultats des vérifications exécutées

| Vérification | Résultat |
|---|---|
| `pnpm exec tsc --noEmit` (backend) | OK, 0 erreur |
| `pnpm lint` (backend) | OK, 0 erreur |
| `pnpm test` (unitaires) | **32 suites, 298 tests : OK** |
| `prisma migrate deploy` sur PostgreSQL 17 vide (rôle `NOBYPASSRLS`, script `docker/postgres/init/01-app-role.sh`) | OK : 33 migrations appliquées |
| `pnpm test:e2e` **sans** `db:seed` | **248 échecs / 267** (rôle `reader` absent : 70 occurrences de « Le rôle lecteur est absent ») → reproduit F-14 |
| `pnpm test:e2e` **après** `db:seed`, `.env` local actif | 17/18 suites OK, **266/267 tests OK** ; 1 échec lié au stockage R2 (voir §0) |
| PoC `reports/poc/audit-poc.e2e-spec.ts` (8 scénarios, `STORAGE_DRIVER=local`) | **8/8 : défaut reproduit** (les tests affirment le comportement *actuel* défectueux). Remarque : le `afterAll` de nettoyage échoue sur une FK `fk_terms_acceptance_user` (résidus des tentatives précédentes dans la base jetable) — sans effet sur les résultats ; voir F-25 |
| Frontend (`lint`, `tsc`, `build`) | **Non exécuté** (hors périmètre de cette phase) |
| Tests de charge, scan de dépendances (`pnpm audit`), SAST dédié | **Non exécutés** |

### Vérifications impossibles dans cet environnement

- Comportement réel des prestataires (ordre des événements, retry, champs `amount`/`fee`, délai USSD) : pas de sandbox ni de clés.
- Sauvegardes/restauration : pas d'accès à l'infrastructure de déploiement.
- Isolation RLS **en production** : seul le rôle de la base jetable a pu être contrôlé.
- Exploitabilité réelle de la force brute OTP (limites de débit du proxy, WAF, Turnstile) : estimation par calcul uniquement.

---

## 6. Analyse détaillée des constats

### F-01 — P1 — Webhook en échec de traitement : relance acquittée sans être rejouée

- **Fichiers** : `payments.service.ts:493-530` (`handleWebhook`), `:1027-1054` (`recordEvent`), `:537-615` (`processAccepted`), `:917-1014` (`applyOutcome`) ; `drivers/openpay-payment.driver.ts:203`, `cinetpay-payment.driver.ts:233`, `feexpay-payment.driver.ts:233`, `pawapay-payment.driver.ts:193` (eventId déterministe).
- **Preuve** : `recordEvent` insère l'événement **avant** le traitement ; si `processAccepted/applyOutcome` lève (deadlock, coupure de connexion, timeout de transaction 5 s Prisma, erreur dans `freezeForOrder`…), l'événement reste `received` et la requête répond 500. Au retry du prestataire, l'`eventId` est **dérivé** (`<transactionId>:<statut>`) donc identique → `P2002` → `recordEvent` renvoie `null` → `handleWebhook` répond `200 {received:true}` **sans rien traiter** (`:509-514`, commentaire : « déjà reçu, donc déjà traité » — faux).
- **PoC-03** : l'échec injecté dans la transaction `applyOutcome` (rollback) produit `500` au 1ᵉʳ appel ; le 2ᵉ appel identique répond `200` ; `payment.status = pending`, `order.status = awaiting_payment`, aucun accès.
- **Scénario** : lecteur paie en Mobile Money ; webhook arrive pendant un pic de charge / redémarrage ; échec transitoire ; retry ignoré ; le lecteur est débité, sans livre.
- **Atténuation existante** : `POST /payments/:id/status` (`syncStatus`) re-vérifie chez le prestataire avec un `eventId` aléatoire ; si le lecteur rouvre la page de paiement et que le front sonde, l'état se corrige. Mais : (a) aucune garantie que le lecteur revienne, (b) aucun job de fond, (c) un paiement `initialized` sans référence n'est libéré que par la prochaine tentative utilisateur.
- **Conséquences** : encaissement sans livraison, litiges, perte de confiance au lancement.
- **Probabilité / impact** : moyenne (toute indisponibilité transitoire pendant un webhook) / élevé (par occurrence : montant d'un livre ; en volume : réputationnel).
- **Correctif recommandé** : (1) ne considérer un doublon comme « déjà traité » que si l'événement existant est `processed|ignored` ; s'il est `received|failed` (non terminal), **rejouer** le traitement (verrou de ligne `SELECT … FOR UPDATE SKIP LOCKED` ou transition conditionnelle `received → processing`) ; (2) ajouter un balayeur périodique (cron NestJS/pg-boss) : tout `payment` `pending|initialized` de plus de N minutes → `verify()` + `processAccepted` ; tout `payment_event` `received|failed` de plus de N minutes → retraitement ; (3) alerte sur les événements bloqués.
- **Tests** : webhook avec échec injecté puis rejeu ⇒ commande `paid`, un seul accès ; balayeur : paiement `pending` + prestataire en `success` ⇒ finalisé ; non-régression d'idempotence (3 envois ⇒ 1 accès).
- **Confiance** : élevée.

### F-02 — P1 — Annulation locale pendant un paiement en cours, puis succès

- **Fichiers** : `orders/order-status.ts:12-24` (`cancelled: []`, `failed: [awaiting_payment, cancelled]`), `orders.service.ts:192-227` (`cancel`), `payments.service.ts:587-599` (transition refusée → événement `ignored`), `frontend/src/components/payment/payment-panel.tsx:222-229` (bouton « Annuler la commande » affiché tant que la commande est payable, y compris `awaiting_payment`).
- **Preuve (PoC-01)** : commande payée en Mobile Money (paiement `pending`, commande `awaiting_payment`), le lecteur annule (`POST /orders/:n/cancel` → 200), puis le webhook de succès authentique arrive : `order = cancelled`, `payment = pending` (jamais `successful`), 0 droit d'accès, événement `ignored`. Le prestataire a encaissé, GeBook considère la commande comme annulée et le paiement comme non abouti ; aucun remboursement automatique (et impossible, F-04).
- **Variante** (par lecture de la table de transitions) : attempt A `failed` → commande `failed` ; attempt B ouverte (`failed → awaiting_payment`) ; si le webhook `failed` d'une tentative A arrive *après* l'ouverture de B pendant que B est `pending`, la commande repasse `failed`, et le succès de B est alors **ignoré** (`failed → paid` interdit). Non reproduit séparément.
- **Conséquences** : encaissement sans livraison ; support manuel.
- **Probabilité / impact** : moyenne (le bouton est proposé juste après l'envoi du USSD ; USSD asynchrone) / élevé.
- **Correctif** : interdire l'annulation tant qu'un `Payment` est `pending|initialized` (ou la rendre « demande d'annulation » asynchrone) ; accepter `cancelled|failed → paid` **quand un paiement `successful` authentifié arrive** (le fait financier prime sur l'état déclaré de la commande) ; ne faire passer la commande à `failed` que si **aucun** autre paiement n'est en vol.
- **Tests** : annulation puis succès ⇒ commande `paid` + accès (ou remboursement déclenché) ; échec A + pending B + succès B ⇒ `paid`.
- **Confiance** : élevée.

### F-03 — P1 — Double succès sur la même commande

- **Fichiers** : `payments.service.ts:187-208` (abandon d'une tentative `initialized` sans référence après 10 min), `:567-573`, `:934-963` (garde sur `payment.status`, pas sur `order`), `:984-991` (`createMany` sans `skipDuplicates`), `order-status.ts:27-29` (`from === to` autorisé).
- **Preuve (PoC-02)** : tentative A déclarée `failed` (timeout USSD), tentative B ouverte, **puis** succès tardif de A (commande `paid`, 1 accès) **puis** succès de B : la transaction échoue sur l'unicité `reader_library.order_item_id` ⇒ rollback complet, réponse ≥ 500, `payment B = pending` pour toujours, `payment_event` bloqué à `received` ; le retry du prestataire est acquitté 200 (F-01). Le lecteur a payé deux fois ; GeBook ne le sait pas.
- **Conséquences** : double encaissement non tracé ⇒ réclamations, risque de rétrofacturation, aucun remboursement possible (F-04).
- **Correctif** : à l'application du succès, si la commande est déjà `paid`, enregistrer le paiement comme `successful` *et* le marquer « surpayé / à rembourser » (champ ou table `payment_anomalies`), sans toucher aux droits ; contrainte DB `UNIQUE (order_id) WHERE status='successful'` **pour la détection** (et traiter l'exception en anomalie plutôt qu'en rollback).
- **Tests** : double succès ⇒ 1 accès, 2 paiements `successful`, 1 anomalie « surpaiement », événement `processed`.
- **Confiance** : élevée.

### F-04 — P1 — Aucun remboursement / révocation avec un prestataire réel

- **Fichiers** : `payments.service.ts:742-749` (refus si `!supportsRefund`) ; `supportsRefund: false` dans CinetPay, FeexPay, PawaPay, OpenPay (`drivers/*.driver.ts`) ; `true` seulement dans `fake-payment.driver.ts:62` ; `orders.service.ts:331-335` (`updateStatus → refunded` interdit) ; seul point qui passe `reader_library` à `revoked` : `payments.service.ts:786-792`.
- **Preuve** : recherche de `revoke`/`AccessStatus.revoked` : un seul site d'écriture, dans `refund()`. Aucune route « marquer remboursé hors plateforme », ni révocation manuelle d'accès, ni annulation manuelle d'une `sale_distribution`.
- **Scénario** : remboursement effectué via le back-office du prestataire (ou rétrofacturation) : le lecteur garde l'accès au livre, la vente reste `available` et l'auteur est payé (F-07).
- **Conséquences** : pertes directes (livres payés aux auteurs mais remboursés), impossibilité de traiter les litiges autrement que par SQL manuel.
- **Correctif** : endpoint admin « enregistrer un remboursement externe » (référence prestataire, montant, motif, idempotent) qui exécute la **même transaction** que `refund()` sans appel réseau ; révocation manuelle d'accès journalisée.
- **Tests** : remboursement externe ⇒ accès révoqué, distribution annulée, reversement recalculé, idempotent.
- **Confiance** : élevée.

### F-05 — P1 — Connexion sans mot de passe par OTP + plafond contournable

- **Fichiers** : `auth.controller.ts:139` et `:163` (`POST /auth/login/otp`, `/auth/login/otp/resend` : **ni mot de passe ni `TurnstileGuard`**), `auth.service.ts:246-287` (`verifyLoginOtp`), `:289-` (`resendLoginOtp`), `login-throttle.service.ts:38-72` (`isBlocked` puis `hit` : lecture puis écriture séparées), `login-otp.service.ts:111-135`.
- **Preuve** : pour un compte vérifié, `resend` (réponse 204 uniforme) émet un code à 6 chiffres valide 10 min **sans** connaître le mot de passe ; `login/otp` crée une session pour `(email, code)` sans preuve du mot de passe. PoC-08 : (a) session obtenue via resend + login/otp sans mot de passe (le code lu dans la boîte du compte de test) ; (b) 40 requêtes fausses **simultanées** : les **40** sont évaluées (401) au lieu de 5 — le contrôle `isBlocked` précède de beaucoup les `hit`.
- **Exploitation (estimation, non démontrée)** : par fenêtre de 15 min et par e-mail ciblé, une rafale de ~100 essais passe le contrôle avant que le compteur n'atteigne 5. Probabilité de succès par fenêtre ≈ 100/10⁶ = 10⁻⁴ ; ≈ 96 fenêtres/jour ⇒ ~1 %/jour/compte, ~30 % en un mois, jusqu'à blocage par un contrôle externe. Le plafond global `ThrottlerGuard` (100 req/min/IP) est **désactivé en `NODE_ENV=test`** : le PoC ne mesure donc pas ce plafond — mais il ne protège pas contre plusieurs IP. Le titulaire reçoit un e-mail à chaque `resend` (signal de détection partiel).
- **Conséquences** : prise de compte ciblée, y compris admin plateforme (accès aux remboursements/retraits).
- **Correctif** : (1) lier l'OTP à une **tentative de connexion préalable** (jeton `challengeId` émis par `login` après vérification du mot de passe, lié au code, usage unique) ; `resend` et `verify` exigent ce jeton ; (2) rendre la limite atomique (`UPDATE … SET count = count+1 WHERE key=? RETURNING count` avant de comparer) ; (3) invalider le code après N essais ; (4) Turnstile sur `resend`.
- **Tests** : rafale de 50 essais parallèles ⇒ ≤ 5 évalués ; `login/otp` sans challenge ⇒ 401.
- **Confiance** : mécanisme élevée ; exploitabilité réelle moyenne.

### F-06 — P2 — Deux remboursements concurrents

- **Fichiers** : `payments.service.ts:709-721` (lecture du statut), `:756-768` (appel prestataire), `:777-816` (transaction : `payment.update`/`order.update` **sans condition**).
- **Preuve (PoC-04)** : deux `POST /admin/orders/:id/refund` simultanés ⇒ deux 200, `driver.refund` appelé **2 fois**.
- **Atténuation** : seul le pilote `fake` rembourse aujourd'hui ⇒ latent. Devient P1 dès qu'un prestataire réel implémente `refund`.
- **Correctif** : réserver avant l'appel réseau : `UPDATE orders SET status='refunding' WHERE id=? AND status IN (…) RETURNING` (ou `payments.status='refund_pending'`), clé d'idempotence côté prestataire, finalisation conditionnelle, reprise si crash entre l'appel et la transaction (réconciliation).
- **Confiance** : élevée (comportement), faible exposition actuelle.

### F-07 — P2 — Remboursement vs reversement déjà réservé

- **Fichiers** : `payments.service.ts:803-809` (cancel des `pending|available` **même si `payoutId` est posé**), `admin-payouts.service.ts:194-197` (`markPaid` : `updateMany({payoutId:id}) → paid` sans filtre de statut), `payouts.service.ts:189-` (montant figé après réservation).
- **Preuve (PoC-07)** : vente → retrait demandé → remboursement ⇒ `sale_distribution = cancelled` mais `payoutId` conservé, `payout.amount` inchangé ; approbation + `markPaid` ⇒ la ligne passe à **`paid`**. L'auteur est payé pour une vente remboursée.
- **Note** : le commentaire du code (« aucun mécanisme actuel ne peut produire [un versement déjà effectué] ») est caduc depuis l'arrivée des retraits.
- **Correctif** : au remboursement, si la ligne est rattachée à un retrait non versé : détacher la ligne **et** recalculer/annuler le retrait ; si déjà `paid` : créer un avoir/ajustement négatif sur le prochain retrait. `markPaid` ne doit modifier que les lignes `available` du retrait ; vérifier `SUM(lines) = payout.amount` avant versement.
- **Confiance** : élevée ; exposition conditionnée à F-04 (remboursements possibles).

### F-08 — P2 — Retraits : machine à états non atomique (plausible)

- **Fichiers** : `admin-payouts.service.ts:85-115` (`approve` : lecture puis `update` sans condition sur le statut), `:117-173` (`reject`), `:175-230` (`markPaid`).
- **Scénario** : T1 `markPaid` lit `approved` ; T2 `reject` lit `approved`, commit (lignes `payoutId=null`, retrait `cancelled`) ; T1 `updateMany({payoutId})` ne touche rien puis `payout.update → paid`. Résultat : retrait `paid` avec lignes `available` et libres ⇒ nouveau retrait possible = **double versement**. Nécessite deux administrateurs agissant à la même seconde.
- **Statut** : déduit du code, **non reproduit**.
- **Correctif** : transitions conditionnelles `UPDATE payouts SET status=… WHERE id=? AND status=? RETURNING` ; abandonner si 0 ligne.

### F-09 — P2 — Aucune idempotence de commande ni contrôle de doublon d'achat

- **Fichiers** : `orders.service.ts:60-134`, `dto/create-order.dto.ts` (pas de clé d'idempotence, `items` non borné), schéma `ReaderLibrary` (unicité par `orderItemId` seulement).
- **PoC-05** : deux `POST /orders` simultanés ⇒ deux commandes ; payées toutes deux ⇒ ≥ 2 droits d'accès actifs sur le même format.
- **Conséquences** : double clic/timeouts réseau ⇒ commandes en double (visibles au support) et possible double facturation d'un même livre numérique.
- **Correctif** : en-tête `Idempotency-Key` stocké avec contrainte unique `(user_id, key)` ; pour le numérique, refuser (ou dédupliquer) l'achat d'un format déjà possédé ; réutiliser une commande `pending` identique récente.

### F-10 — P2 — Stock physique non décrémenté

- **Fichiers** : `orders.service.ts:397-405` (seul usage de `stockQuantity` dans tout `src/`).
- **PoC-06** : stock 1, deux commandes simultanées ⇒ deux 201 ; après paiement, `stockQuantity` inchangé (=1).
- **Correctif** : décrément conditionnel `UPDATE work_formats SET stock_quantity = stock_quantity - $q WHERE id=? AND (unlimited_stock OR stock_quantity >= $q)` à la confirmation de paiement (ou réservation à la commande avec expiration) ; recrédit en cas d'annulation/échec.

### F-11 — P2 — `fake` actif et par défaut après le seed

- **Fichiers** : `prisma/seed.ts:121-129` (`fake`, `status: active`, refund+payout), `:278-284` (`default_payment_provider = fake`), `payments.module.ts:49-67` (pilote toujours enregistré), `payments.service.ts:1078-1102` (`resolveProvider` accepte tout `providerCode` actif envoyé par le client).
- **Constat** : le seed est requis pour créer les rôles (cf. F-14) ⇒ il tournera en production. Un lecteur peut ouvrir `POST /payments {providerCode:'fake'}` ; il ne peut pas le « valider » (`simulate` interdit en prod, `verify()` renvoie toujours `failed`, signature HMAC requise), donc pas de gratuité — mais le paiement par défaut est inopérant tant qu'un admin n'a pas changé le réglage, et `fake` accepte des remboursements/payouts « réussis » sans argent.
- **Correctif** : ne pas enregistrer `FakePaymentDriver` (ni le seeder `fake`) hors `NODE_ENV !== production` ; seed de production séparé (rôles + catégories seulement) ; refuser un `providerCode` fourni par le client qui n'est pas dans une liste blanche côté serveur.

### F-12 — P2 — Webhook : écriture et appels sortants non authentifiés

- **Fichiers** : `webhooks.controller.ts` (aucune garde), `payments.service.ts:498-514`, `drivers/openpay-payment.driver.ts:152-206` et `feexpay-payment.driver.ts` (pas de signature : « seule » la re-lecture authentifiée fait foi).
- **Constat** : toute requête `POST /webhooks/openpay` (corps JSON ≤ limite Express) provoque (a) un appel sortant authentifié `GET /v1/transaction/status/<reference>` vers le prestataire, (b) l'insertion d'un `payment_event` (`eventId = null` ⇒ jamais dédupliqué) contenant le JSON de l'attaquant. Plafond : `ThrottlerGuard` 100/min/IP.
- **Impact** : croissance non bornée de `payment_events` (aucune politique de purge), consommation du quota API prestataire (risque de blocage des vrais statuts). L'authenticité de la décision reste correcte.
- **Correctif** : ne persister l'événement qu'après avoir résolu un `Payment` existant (référence connue) ; rate-limit dédié par IP et par prestataire ; rétention/purge ; allow-list d'IP prestataires si disponible.

### F-13 — P2 — Invariants financiers non portés par la base

- **Constat** (migrations lues) : présents → montants ≥ 0 (`chk_*`), unicités `(provider,event)`, `provider_transaction_id`, `idempotency_key`, `order_item_id` (library et distribution), index partiel « en vol ». **Absents** : (i) `UNIQUE (order_id) WHERE status='successful'` ; (ii) `payments.expected_amount = orders.total_amount` et `orders.total = Σ line_total` ; (iii) `Σ(author_net+commission+fee)=gross` par distribution ; (iv) `payouts.amount = Σ lignes réservées` ; (v) immuabilité : des politiques `DELETE` existent pour `orders`, `payments`, `sale_distributions` en contexte plateforme (`20260823020200…`, `20260823020400…`), et `payment_events_update` autorise la modification de la trace brute.
- **Impact** : une régression ou une intervention manuelle peut corrompre silencieusement la comptabilité ; la reconstitution d'un incident repose sur des tables modifiables.
- **Correctif** : contraintes (i)(iv) par triggers/`CHECK`/index partiel ; journal d'écritures append-only (`ledger_entries`) alimenté dans les transactions existantes ; retrait des `DELETE` financiers en production ; requête de réconciliation quotidienne (cf. feuille de route).

### F-14 — P2 — CI et tests

- **CI** : `.gitlab-ci.yml:48-57` exécute `db:deploy` puis `test:e2e` **sans** `db:seed` ⇒ reproduit : 248/267 échecs (rôle `reader` absent). Soit la CI est rouge, soit elle n'a jamais exécuté ce job tel quel.
- **Hermétisme** : la suite lit `backend/.env`/`.env.<NODE_ENV>` ; avec `STORAGE_DRIVER=r2` elle écrit sur le bucket réel (cf. §0) ; un test dépend du disque local.
- **Trous de couverture** : aucun test de concurrence (les 267 tests e2e sont séquentiels, `maxWorkers: 1`), aucun test « finalisation locale échoue après confirmation du prestataire », aucun test de rejeu après échec. Les tests unitaires de `PaymentsService` utilisent des mocks de Prisma (`payments.service.feexpay.spec.ts`) qui ne peuvent pas démontrer l'atomicité.
- **Correctif** : étape CI `db:seed` (ou fixtures de test créant les rôles), `.env.test` et neutralisation systématique de `STORAGE_DRIVER`/SMTP en test, migration des PoC de cet audit en tests de non-régression, tests de concurrence (`Promise.all`) sur achats/remboursements/retraits.

### F-15 — P2 — Téléchargements : mémoire et limite non atomique

- **Fichiers** : `library.service.ts:189-207` (`count` puis `create` : deux requêtes concurrentes passent la limite), `:199` (`readAndVerify` lit **tout** le fichier en `Buffer` + SHA-256), `library.controller.ts` (réponse `StreamableFile(buffer)`), `docker-compose.yml:73` (`mem_limit: 2g`), plafond d'upload 100 Mo (`max_pdf_size_mb`).
- **Impact** : ~20 téléchargements concurrents de gros fichiers ⇒ pression mémoire/OOM du conteneur ; contournement de la limite de téléchargements par requêtes parallèles.
- **Correctif** : flux (`Readable`) depuis R2/disque ; hash vérifié à l'upload (déjà stocké) plutôt qu'à chaque lecture, ou en streaming ; incrément atomique du compteur (`INSERT … SELECT … WHERE count < limit` ou compteur sur `reader_library`).

### F-16 — P2 — Exploitation

- `docs/DEPLOYMENT.md` : aucune mention de sauvegarde, de `pg_dump`, de PITR ni de test de restauration (recherche négative). Une base contenant les ventes et les droits d'accès est le seul état irremplaçable ; R2 est l'autre.
- Aucun identifiant de corrélation HTTP, pas de métriques (taux d'échec de paiement, événements `received|failed`, paiements `pending` > N min, écart entre `Σ payments` et `Σ distributions`). Les logs de paiement sont JSON mais non corrélés (pas de `requestId`).
- **Correctif** : sauvegardes quotidiennes + WAL, restauration testée trimestriellement ; `requestId` (middleware) propagé dans les logs et `payment_events` ; 4 alertes minimales (cf. feuille de route).

### F-17 — P2 — Montant notifié incohérent

- **Fichier** : `payments.service.ts:577-585`. Si `paidAmountMinor !== expectedAmount` : événement `failed`, `BadRequestException`, paiement **inchangé** (`pending`). Aucun marqueur « à examiner », aucune alerte. Cas plausible : frais déduits par l'opérateur, arrondi, devise différente, montant partiel (le contrôle est une égalité stricte).
- **Impact** : argent reçu (voire partiel), commande non finalisée, plus aucune relance (F-01).
- **Correctif** : statut `requires_review` + notification interne ; politique explicite (accepter ≥ attendu, sous-paiement ⇒ crédit/relance) ; vérification de devise.

### F-18 — P2 (plausible) — Pool et transactions systématiques

- `PrismaService.withRlsContext` ouvre une transaction (3 `set_config` + la requête) pour **chaque** lecture ; `PrismaPg` est créé avec la taille de pool par défaut de `pg` (10), sans réglage `max`, `idleTimeoutMillis`, ni `statement_timeout`/`idle_in_transaction_session_timeout`. Les pages de liste exécutent plusieurs `withRlsContext` successifs. Sous charge, la file d'attente de connexions peut saturer avant le CPU ; le timeout par défaut des transactions interactives de Prisma (5 s) coïncide avec les durées de `applyOutcome` (F-01).
- **À mesurer** : test de charge sur `/orders`, `/library`, `/webhooks`. Non réalisé.

### F-19 à F-25 — P3 (synthèse)

- **F-19** : `auth.service.ts:96-104` renvoie 409 « Un compte existe déjà avec cette adresse e-mail » (énumération, malgré l'anti-énumération du login) ; `findUnique` puis `create` non atomiques ⇒ 500 sur course (`P2002` non traité).
- **F-20** : `frontend/app/api/admin|account|author/[...path]/route.ts` : `headers.set("origin", incomingUrl.origin)` quand `Origin` est absent (contourne le contrôle d'origine de l'API pour un client sans en-tête) ; aucun rejet des segments `..` (le relais `media` en a un) ⇒ un utilisateur authentifié peut atteindre d'autres routes de l'API via ce relais avec son propre cookie (pas d'élévation de droits constatée).
- **F-21** : `SampleThrottleService` en mémoire ; faux compteur dès deux instances (documenté dans le code).
- **F-22** : `items` sans `ArrayMaxSize` ; `POST /payments/:id/status` appelle le prestataire à chaque requête (seule limite : 100/min/IP) ; `MarkPayoutPaidDto.providerReference` obligatoire (`@IsString() @Length(0,190)` sans `@IsOptional`) et collision d'unicité non traduite (500).
- **F-23** : aucune requête de contrôle (`pg_roles.rolsuper/rolbypassrls`) au démarrage ; si la base est configurée avec un superuser, la RLS est inerte sans erreur (le script `docker/postgres/init/01-app-role.sh` est présent et la CI l'exécute — la régression signalée par l'ancien audit du 2026-08-29 est corrigée).
- **F-24** : `currency: 'XAF'` figé dans `orders.service.ts:129`, `payments.service.ts:643,678` ; `Order.currency` prend le défaut `XAF` sans lire `WorkFormat.currency` (le DTO de format n'expose pas la devise ⇒ latent) ; la devise du webhook n'est jamais comparée.
- **F-25** : suppression d'un utilisateur impossible s'il a une acceptation de CGU (`fk_terms_acceptance_user RESTRICT`) ou un retrait (`fk_payouts_requester RESTRICT`) — constaté par l'échec du nettoyage PoC. Pas de parcours d'anonymisation (RGPD / droit à l'effacement).

---

## 7. Points vérifiés et jugés corrects (ne pas casser)

- Montants : `Decimal(12,2)` partout, calcul `price.mul(quantity)` en `Prisma.Decimal`, conversion en unités mineures entières (`money.ts`), égalité stricte au webhook.
- Prix **côté serveur** à la création de commande (le client n'envoie que `workFormatId` + `quantity`) ; instantanés `unitPrice/workTitle/authorName`.
- Webhooks : corps brut (`rawBody: true`), HMAC en temps constant (Fake/PawaPay), re-lecture serveur-à-serveur (CinetPay, FeexPay, OpenPay), événement enregistré avant traitement, unicité `(provider,eventId)`.
- Atomicité : `applyOutcome` = une transaction (`payment` conditionnel → `order` → `reader_library` → `sale_distributions` → événement). `tx` utilisé de bout en bout ; `freezeForOrder(tx, …)` reçoit le client transactionnel ; aucune erreur interceptée-puis-ignorée dans ces blocs.
- Appels réseau (initialisation, vérification, remboursement) **hors** transaction.
- Réservation atomique des soldes de reversement (`updateMany` avec re-évaluation `payoutId: null`).
- Réponses 404 (et non 403) pour les commandes/bibliothèques d'autrui ; `ReaderLibrary` unique par `order_item_id`.
- Sessions : jeton aléatoire 32 octets, hash SHA-256, purge à la désactivation du compte, révocation après changement de mot de passe.
- Secrets de production : valeurs de développement refusées par `validateEnvironment` en `NODE_ENV=production` ; credentials des prestataires chiffrés (AES-256-GCM), non renvoyés.

*Aucune valeur de secret n'a été affichée dans ce rapport. Emplacements sensibles : `backend/.env` (non versionné, contient identifiants R2/SMTP/DB), `.env.docker.example`/`.env.staging.example` (exemples).*

---

## 8. Recommandations priorisées (résumé)

1. **Cette semaine** : F-01 (rejeu des événements non terminaux + balayeur), F-02 (interdire l'annulation pendant un paiement ; `cancelled|failed → paid` sur succès authentifié), F-03 (anomalie « surpaiement »), F-05 (OTP lié à un challenge + limite atomique).
2. **Avant l'ouverture au public** : F-04 + F-07 (remboursement externe + recalcul des retraits), F-11 (retirer `fake` de la production, seed de production), F-14 (CI + tests de concurrence/défaillance), F-16 (sauvegardes, alertes).
3. **Ensuite** : F-06, F-08, F-09, F-10, F-12, F-13, F-15, F-17.
4. Détails, effort et dépendances : [`remediation-roadmap.md`](remediation-roadmap.md).
