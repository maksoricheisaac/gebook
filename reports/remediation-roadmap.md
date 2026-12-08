# GeBook — Feuille de route de remédiation

Complément de [`software-engineering-audit.md`](software-engineering-audit.md) et [`critical-flows-analysis.md`](critical-flows-analysis.md). **Aucune de ces corrections n'a été appliquée** (phase 1 = audit). Efforts exprimés en jours-ingénieur d'une personne connaissant la base de code, hors revue et déploiement ; ce sont des **ordres de grandeur** (±50 %), non des engagements.

Compatibilité : toutes les propositions utilisent des primitives disponibles avec **Prisma 7 + PostgreSQL 17** (`updateMany` conditionnel, `$queryRaw` pour `SELECT … FOR UPDATE SKIP LOCKED`, index partiels et triggers via migrations SQL manuelles). Aucune nouvelle dépendance n'est *requise* ; un ordonnanceur de tâches (`@nestjs/schedule`, ou `pg-boss` si l'on veut des retries persistants) est recommandé pour le balayeur — à décider.

Légende risque de régression : **F**aible · **M**oyen · **É**levé.

---

## 1. Corrections urgentes (avant tout paiement réel en production)

| # | Action | Constats | Effort | Dépendances | Risque |
|---|---|---|---|---|---|
| U1 | **Rejouer les événements non terminaux.** Dans `handleWebhook`, sur `P2002`, relire l'événement : si `processed|ignored` ⇒ 200 ; si `received|failed` ⇒ relancer `processAccepted` (verrou `FOR UPDATE SKIP LOCKED` ou transition atomique `received→processing`). Ne plus répondre 200 pour un `failed` récupérable (réponse 5xx pour déclencher le retry du prestataire). | F-01 | 1,5 j | — | M (cœur du flux) |
| U2 | **Balayeur de réconciliation** (toutes les 2–5 min) : `payments` en `pending|initialized` de plus de N min ⇒ `verify()` + `processAccepted` ; événements `received` > N min ⇒ retraitement ; limites de débit vers le prestataire. | F-01, F-17, S6 | 3 j | choix de l'ordonnanceur ; U1 | M |
| U3 | **Interdire l'annulation tant qu'un paiement est en vol** (`pending|initialized`) côté API *et* masquer le bouton côté UI. Accepter `cancelled|failed → paid` à la réception d'un succès authentifié (le fait financier prime). Ne faire passer la commande à `failed` que si aucun autre paiement n'est en vol. | F-02 | 1,5 j | — | M |
| U4 | **Surpaiement / paiement tardif** : si la commande est déjà `paid`, enregistrer le paiement comme `successful` + anomalie « à rembourser » (table `payment_anomalies` ou statut), au lieu d'un rollback. | F-03 | 1,5 j | U1 | M |
| U5 | **Sécuriser l'OTP** : jeton de défi (`challengeId`) émis par `login` après mot de passe, lié au code, usage unique, exigé par `resend` et `login/otp` ; limite atomique (`UPDATE … RETURNING`), invalidation du code après 5 échecs, Turnstile sur `resend`. | F-05 | 2 j | frontend (page OTP) | M |
| U6 | **Retirer `fake` de la production** : ne pas enregistrer `FakePaymentDriver` si `NODE_ENV=production`, scinder `seed` (production : rôles + catégories ; dev : fake + démo), liste blanche serveur des `providerCode`. | F-11 | 1 j | — | F |
| U7 | **Corriger la CI** : ajouter `db:seed` (ou fixtures de rôles) avant `test:e2e` ; fournir un `.env.test` ; forcer `STORAGE_DRIVER=local` et un `MailService` factice dans les tests. | F-14 | 0,5 j | — | F |

## 2. Garanties d'intégrité des données

| # | Action | Constats | Effort | Dépendances | Risque |
|---|---|---|---|---|---|
| D1 | `UNIQUE (order_id) WHERE status='successful'` sur `payments` (index partiel, migration SQL manuelle). Vérifier avant migration qu'aucune donnée existante ne le viole. | F-03, F-13 | 0,5 j | U4 (gestion de l'exception) | M |
| D2 | **Remboursement externe + recalcul des retraits** : endpoint admin « enregistrer un remboursement » (référence, montant, motif, **idempotent**) qui exécute la TX de `refund()` sans NET ; si la ligne est rattachée à un retrait non versé ⇒ détacher et recalculer le retrait ; si déjà versé ⇒ ajustement négatif sur le prochain retrait. `markPaid` ne touche que les lignes `available` du retrait. | F-04, F-07 | 4 j | U2 | É (argent) |
| D3 | **Réservation de stock** : décrément conditionnel à la confirmation (ou réservation expirante à la commande) + recrédit sur annulation/échec ; UI « épuisé ». | F-10 | 2 j | — | M |
| D4 | **Retraits : transitions conditionnelles** (`UPDATE … WHERE status=? RETURNING`), vérification `Σ lignes = amount`, `providerReference` optionnelle + gestion de l'unicité (409). | F-08, F-22 | 1,5 j | — | F |
| D5 | **Remboursement en deux temps** : réserver (`order.status='refunding'` ou `payment.status='refund_pending'`) avant l'appel réseau, clé d'idempotence côté prestataire, finalisation conditionnelle, reprise par le balayeur. | F-06 | 2,5 j | U2 ; un prestataire supportant le remboursement | M |
| D6 | **Journal financier append-only** (`ledger_entries`, sans UPDATE/DELETE via RLS/trigger) alimenté dans les TX existantes ; retirer les politiques `DELETE` sur `orders/payments/sale_distributions` en production. | F-13 | 4 j | décision comptable | M |
| D7 | Contrainte/Trigger : `payments.expected_amount = orders.total_amount`, `orders.total = Σ lignes` ; politique devise (vérifier la devise du webhook, supprimer le `'XAF'` codé en dur). | F-13, F-24 | 1,5 j | D6 conseillé | F |
| D8 | Statut `requires_review` pour les montants incohérents + alerte interne ; politique explicite sur sous/sur-paiement. | F-17 | 1 j | U2 | F |
| D9 | Parcours d'anonymisation des utilisateurs (remplacer les FK `RESTRICT` bloquantes par pseudonymisation ; conserver l'historique financier). | F-25 | 2 j | juridique | M |

## 3. Corrections de sécurité

| # | Action | Constats | Effort | Dépendances | Risque |
|---|---|---|---|---|---|
| S1 | (Voir U5.) Ajouter un test de non-régression : 50 essais parallèles ⇒ ≤ 5 évalués. | F-05 | inclus | — | — |
| S2 | Webhook : ne persister qu'après résolution d'un `Payment` connu ; limite de débit dédiée par IP et par prestataire ; purge/rétention de `payment_events` ; (si possible) liste d'IP du prestataire. | F-12 | 1,5 j | — | F |
| S3 | Inscription : réponse uniforme (« si l'adresse est valide, un e-mail est envoyé ») ; traiter `P2002`. | F-19 | 0,5 j | UX | F |
| S4 | Proxys Next.js : ne pas fabriquer `Origin` ; rejeter les segments `..`/`%2e%2e` ; restreindre la liste des routes relayées. | F-20 | 0,5 j | — | F |
| S5 | Vérification au démarrage : `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user` ⇒ refus de démarrer en production. | F-23 | 0,5 j | — | F |
| S6 | `ArrayMaxSize` sur `items`, limite dédiée sur `/payments/:id/status`, plafond de taille du corps webhook. | F-22 | 0,5 j | — | F |

## 4. Fiabilité et idempotence

| # | Action | Constats | Effort | Dépendances | Risque |
|---|---|---|---|---|---|
| R1 | **Idempotence de commande** : en-tête `Idempotency-Key` (unique `(user_id, key)`), refus/dédoublonnage de l'achat d'un format numérique déjà possédé, réutilisation d'une commande `pending` identique récente. | F-09 | 2 j | frontend (clé par formulaire) | M |
| R2 | Journal d'activité : l'écrire **dans** la TX financière (ou via une petite table outbox) pour qu'une panne ne renvoie pas 500 après commit. | S8 | 1 j | — | F |
| R3 | Timeouts : `statement_timeout`, `idle_in_transaction_session_timeout` côté rôle ; `maxWait/timeout` explicites sur les `$transaction` sensibles. | F-18 | 0,5 j | mesures | F |
| R4 | E-mails post-commit : sortir `notifyPaymentOutcome` de la requête webhook (file/`setImmediate` + journal) pour raccourcir la réponse au prestataire. | S8 | 1 j | R2 | F |

## 5. Performance

| # | Action | Constats | Effort | Dépendances | Risque |
|---|---|---|---|---|---|
| P1 | Téléchargements en flux (R2 `GetObject` stream / `createReadStream`), limite de téléchargements atomique (`INSERT … WHERE (SELECT count) < limit` ou compteur sur `reader_library`) ; hash vérifié à l'upload. | F-15 | 2 j | — | M |
| P2 | Réglage du pool (`max`, timeouts) ; regrouper les lectures d'une même requête dans une seule `withRlsContext` ; test de charge `/orders`, `/library`, `/webhooks` (k6). | F-18 | 2 j | R3 | F |
| P3 | Throttle des extraits : stockage partagé (table/Redis) si > 1 instance. | F-21 | 0,5–1 j | — | F |

## 6. Tests et observabilité

| # | Action | Constats | Effort | Dépendances | Risque |
|---|---|---|---|---|---|
| T1 | **Transformer les 8 PoC en tests de non-régression** (inverser les assertions après chaque correctif) et les brancher à la CI. | F-14 | 1 j + au fil des correctifs | U7 | F |
| T2 | Tests de concurrence : achats, remboursements, retraits, double webhook (`Promise.all`) ; tests de défaillance (échec injecté dans `applyOutcome`, `freezeForOrder`, crash entre NET et TX). | F-14 | 3 j | T1 | F |
| T3 | `requestId` (middleware) propagé aux logs et à `payment_events` ; **métriques et alertes** minimales : (a) paiements `pending` > 15 min, (b) événements `received|failed` > 5 min, (c) écart quotidien `Σ payments successful − Σ sale_distributions − Σ remboursements`, (d) taux d'échec par prestataire. | F-16 | 3 j | choix de la stack (Prometheus/Grafana, Sentry…) | F |
| T4 | Requête de **réconciliation quotidienne** (SQL) et rapport envoyé à l'équipe ; rapprochement avec l'export du prestataire (CSV). | F-13, F-17 | 2 j | D6 | F |
| T5 | `pnpm audit`/SCA et SAST (CodeQL/Semgrep) dans la CI ; build frontend dans la CI (déjà présent). | — | 1 j | — | F |

## 7. Améliorations architecturales (à décider, pas nécessairement maintenant)

| # | Action | Justification | Effort | Risque |
|---|---|---|---|---|
| A1 | File de tâches persistante (pg-boss) pour balayeur, mails, génération d'aperçus, retries bornés. | U2/R4 ; évite un worker maison. | 3–4 j | M |
| A2 | Séparation « intention de paiement » / « fait financier » (`payment_intents` vs `payments` immuables). | F-03/F-13, auditabilité. | 5+ j | É |
| A3 | Sauvegardes : `pg_dump` quotidien + WAL, copie hors site, **test de restauration trimestriel documenté** dans `docs/DEPLOYMENT.md` ; versionnage du bucket R2. | F-16 | 1–2 j | F |
| A4 | Séparer l'environnement de développement de la configuration par défaut (aucun `.env` de développement ne doit contenir d'identifiants R2/SMTP réels). | §0 de l'audit (incident), F-14 | 0,5 j | F |

---

## Ordonnancement recommandé

```
Semaine 1 : U7 → U1 → U3 → U4(+D1) → U6 → U5          (tests : T1 au fil de l'eau)
Semaine 2 : U2 → D2 → D8 → S2 → S5                      (réconciliation + remboursement externe)
Semaine 3 : R1 → D3 → D4 → D5 → T2 → T3                 (idempotence, stock, tests de concurrence, alertes)
Semaine 4 : D6 → D7 → P1 → P2 → T4 → A3 → S3/S4/S6      (journal financier, performance, sauvegardes)
```

Critère de sortie « prêt à encaisser » (à vérifier, pas à présumer) : tous les PoC inversés et verts en CI ; un paiement réel de test en bac à sable de chaque prestataire activé avec **relance volontaire du webhook**, **coupure de la base pendant le webhook**, **annulation pendant le USSD** et **double paiement** ; une restauration de sauvegarde testée.
