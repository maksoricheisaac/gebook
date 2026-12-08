# GeBook — Analyse de bout en bout des flux critiques

Complément de [`software-engineering-audit.md`](software-engineering-audit.md) (les identifiants `F-xx` y sont définis). Commit audité : `2d26ebe` (branche `develop`). Les références `fichier:ligne` sont celles de ce commit. Les scénarios marqués **[PoC]** ont été reproduits par `reports/poc/audit-poc.e2e-spec.ts` sur une base PostgreSQL 17 jetable ; les autres sont déduits de la lecture du code.

> **Fait structurant** : GeBook n'a **pas de portefeuille interne**. L'« achat avec portefeuille » demandé par la mission n'existe pas : le seul moyen de paiement est un paiement externe (Mobile Money / carte via CinetPay, FeexPay, PawaPay, OpenPay, ou `fake` en dev). Il n'y a donc ni solde lecteur, ni débit conditionnel, ni risque de « solde négatif » côté lecteur. Les seuls soldes sont les **soldes de reversement des tenants** (flux 6).

## Légende

`✔` garantie démontrée (code + test) · `✘` défaut · `⚠` risque conditionnel · **TX** = transaction PostgreSQL · **NET** = appel réseau (hors TX).

---

## Flux 1 — Achat d'un livre numérique (commande → paiement externe → accès)

### 1.1 Acteurs et étapes

```
 Lecteur ──POST /orders──▶ OrdersService.create ──TX1──▶ orders + order_items          (status=pending)
        ──POST /payments─▶ PaymentsService.initialize
                              ├─ TX2  payments (initialized, idempotencyKey=uuid)       ✔ index unique "en vol"
                              ├─ NET  driver.initialize()  ─────────────────▶ Prestataire
                              └─ TX3  payments=pending + orders=awaiting_payment
 Prestataire ──POST /webhooks/:code─▶ handleWebhook
                              ├─ NET  driver.parseWebhook (HMAC ou re-lecture API)
                              ├─ TX   INSERT payment_events (unique provider,eventId)   ✔
                              └─ processAccepted ─▶ applyOutcome ──TX4────────────────
                                    UPDATE payments (garde status NOT IN successful,refunded) ✔
                                    UPDATE orders → paid
                                    INSERT reader_library (createMany, unique order_item_id)  ✔
                                    INSERT sale_distributions (freezeForOrder)              ✔
                                    UPDATE payment_events → processed
 Lecteur ──GET /library/:id/download─▶ LibraryService.download (accès = reader_library active)
```

### 1.2 États et transitions de la commande (`order-status.ts:12-24`)

```
 pending ──▶ awaiting_payment ──▶ paid ──▶ processing ──▶ shipped ──▶ delivered
    │              │  ▲ │          │          │             │            │
    │              │  │ └─▶ failed ─┘ (failed→awaiting_payment, failed→cancelled)
    ▼              ▼  │                         ▼             ▼            ▼
 cancelled ◀───────┘  └── (aucune sortie de cancelled)        refunded (depuis paid/processing/shipped/delivered)
```
`cancelled` et `refunded` sont terminaux. `from === to` est toujours autorisé (`:27-29`).

### 1.3 États du paiement

`initialized → pending → {successful | failed | cancelled}` ; `successful → refunded`. Un `failed` peut être « réouvert » par `applyOutcome` (la garde exclut seulement `successful|refunded`, `payments.service.ts:934-940`).

### 1.4 Garanties vérifiées

| Garantie | Mécanisme | Statut |
|---|---|---|
| Prix et total calculés côté serveur | `orders.service.ts:409` (`format.price.mul(quantity)`) | ✔ |
| Une seule tentative « en vol » par (commande, prestataire) | index unique partiel `uq_payments_in_flight` (migration `20260920100000`) + reprise du gagnant sur `P2002` (`payments.service.ts:228-245`) | ✔ |
| Timeout à l'initiation ≠ échec | `isUncertainProviderError` → tentative laissée `initialized`, 503 (`:268-281`) | ✔ |
| Pas de NET dans une TX | `driver.initialize/verify/refund` appelés hors `withRlsContext/$transaction` | ✔ |
| Paiement + commande + accès + commissions atomiques | un seul `$transaction` (`applyOutcome`), `tx` utilisé partout, `freezeForOrder(tx,…)` | ✔ |
| Un seul droit par ligne | `reader_library.order_item_id UNIQUE`, `createMany` sans `skipDuplicates` | ✔ |
| Contrôle du montant | égalité stricte en unités mineures (`:577-585`) | ✔ (voir F-17 pour l'après) |
| Rejeu d'un même événement | unicité `(payment_provider_id,event_id)` + garde `updateMany` | ✔ pour les *succès*… |

### 1.5 Scénarios de défaillance

| # | Scénario | Résultat observé / déduit | Réf. |
|---|---|---|---|
| S1 | Échec transitoire (deadlock, coupure, timeout TX 5 s, erreur `freezeForOrder`) pendant `applyOutcome` | Rollback complet (✔ pas d'état partiel). Événement resté `received`, HTTP 500. **Le retry du prestataire est acquitté 200 sans traitement** ; paiement `pending` à vie ; seule une ouverture de la page de paiement (`syncStatus`) peut corriger. **[PoC-03]** | F-01 |
| S2 | Le lecteur annule la commande (bouton affiché pendant `awaiting_payment`) puis valide le USSD | Webhook `successful` → transition `cancelled→paid` refusée → événement `ignored` ; paiement `pending`, commande `cancelled`, 0 accès, argent encaissé. **[PoC-01]** | F-02 |
| S3 | Tentative A `failed` (timeout), B ouverte, succès tardif de A **et** succès de B | A finalise ; B : violation d'unicité `reader_library` ⇒ rollback, `pending` à vie, événement bloqué, retry acquitté. Double encaissement non tracé. **[PoC-02]** | F-03 |
| S4 | Webhook `failed` d'une ancienne tentative alors qu'une autre est `pending` | Commande → `failed` ; le succès de l'autre tentative est ensuite **ignoré** (`failed→paid` interdit). Déduit du code, non reproduit isolément. | F-02 |
| S5 | Notification avec montant ≠ attendu (frais déduits, arrondi) | Événement `failed`, 400, paiement `pending`, aucune alerte, retry avalé (S1). | F-17 |
| S6 | Crash du process entre `driver.initialize` (OK chez le prestataire) et TX3 | Paiement `initialized` sans référence ; protégé 10 min contre une relance puis marqué `failed` à la prochaine tentative utilisateur (`:187-208`). Le débit USSD éventuel n'est jamais rapproché (pas de référence locale). | F-01 |
| S7 | Double clic / timeout puis nouvelle soumission de `POST /orders` | Deux commandes distinctes ; possibilité de payer deux fois le même livre. **[PoC-05]** | — |
| S8 | Panne SMTP / journal d'activité après commit | Mails : erreurs avalées (`dispatch`) ✔. `activityLog.recordForOrder` est `await`é hors TX : une panne renverrait 500 *après* l'écriture financière (la requête est alors rejouée par le client). | — |
| S9 | Webhook pour une transaction inconnue | Événement `ignored`, 200 (aucune fuite). | ✔ |

### 1.6 Effets de bord non annulables par rollback

E-mails de confirmation (après commit, une seule fois par `applyOutcome` réussi), appels au prestataire (`initialize`, `refund`), écriture R2. Les e-mails sont envoyés *après* `applyOutcome` ; si le process meurt entre le commit et l'envoi, aucun mail n'est rejoué (pas d'outbox) — faible impact.

### 1.7 Réponse aux questions de la mission pour ce flux

- *Débiter sans donner accès ?* Oui (S1, S2, S3). *Donner accès sans débiter ?* Non constaté (`simulate` interdit en production ; `fake.verify` renvoie toujours `failed`).
- *Double attribution de droits ?* Non (contraintes DB).
- *Retour à un état cohérent après crash ?* Non automatiquement (pas de balayeur).

---

## Flux 2 — Confirmation et traitement des webhooks

```
 POST /webhooks/:providerCode       (@SkipOriginCheck, aucune AuthGuard)
   1. paymentProvider.findUnique({code})            (ne filtre ni status ni deletedAt)
   2. driver.parseWebhook(rawBody, headers)         HMAC (Fake, PawaPay) | re-lecture API (CinetPay, FeexPay, OpenPay)
   3. recordEvent  → INSERT payment_events           P2002 ⇒ return 200 « déjà reçu »        ← F-01
   4. !signatureValid ⇒ event=failed, 400
   5. processAccepted: payment par providerTransactionId → montant → transition → applyOutcome
```

| Propriété | Évaluation |
|---|---|
| Authenticité | ✔ Correcte. Pour les prestataires sans signature, la décision repose sur une re-lecture authentifiée de l'API de statut ; le corps du webhook n'est jamais cru. |
| Idempotence | ✔ pas de double effet ; ✘ trop forte (perd les événements non traités, F-01). |
| Ordre des événements | ⚠ Un événement `failed` tardif d'une tentative antérieure peut faire passer la commande à `failed` pendant qu'une autre tentative est `pending` (S4). |
| Vérification référence/montant/devise/statut | référence ✔, montant ✔, statut ✔, **devise ✘** (jamais comparée, F-24). |
| Événements en désordre pour un même paiement | `successful` puis `failed` : la garde empêche la régression ✔. `failed` puis `successful` : accepté (utile, mais cf. S3). |
| Délais, réponses perdues | Pas de balayeur : un webhook perdu côté prestataire n'est rattrapé que par `syncStatus` déclenché par le lecteur (F-01). |
| Abus | `POST` anonymes ⇒ `payment_events` (eventId `null`) + appel sortant authentifié (F-12). |

**Table d'événements, clé d'idempotence, outbox, réconciliation** : la table d'événements et la clé d'idempotence **existent déjà** et sont bien conçues. Ce qui manque est (a) une **reprise** des événements non terminaux et (b) un **processus de réconciliation** périodique (pull). Une outbox transactionnelle n'est **pas** nécessaire à ce stade (un seul consommateur, mails non critiques).

---

## Flux 3 — Attribution et retrait des droits d'accès

| Opération | Où | Atomicité | Remarques |
|---|---|---|---|
| Attribution | `applyOutcome` (`payments.service.ts:984-991`) | même TX que le paiement | uniquement les lignes `digital_download` ; les lignes physiques n'ont pas de droit (✔) |
| Lecture/téléchargement | `LibraryService.download` (`library.service.ts:130-212`) | 3 lectures séparées | propriété ✔ (404), statut ✔, expiration ✔, limite **non atomique** (F-15), fichier entier en mémoire (F-15) |
| Révocation | **seulement** `refund()` (`:786-792`) | même TX que le remboursement | aucune révocation manuelle (F-04) |
| Expiration | `expires_at` lue à chaque téléchargement | — | aucun job de nettoyage nécessaire |

États de `reader_library` : `active → revoked | expired`. Aucune transition inverse (`revoked → active`) n'est codée ; un remboursement annulé ne restaure rien (cohérent, mais à documenter).

---

## Flux 4 — Remboursements

```
 Admin ──POST /admin/orders/:id/refund──▶ PaymentsService.refund
   ① SELECT order (hors TX)                         ← lecture du statut
   ② assertOrderTransitionAllowed(order.status → refunded)
   ③ SELECT payment successful
   ④ capacités : driver.supportsRefund && provider.supportsRefund   ← false pour TOUS les prestataires réels
   ⑤ NET driver.refund(transactionId, montant)                 ← aucune clé d'idempotence, aucune réservation préalable
   ⑥ TX: payment=refunded ; reader_library active→revoked ; sale_distributions pending|available→cancelled ; order=refunded
```

| Défaut | Description | Réf. |
|---|---|---|
| Course ①→⑥ | deux requêtes simultanées passent ② et ⑤ : **deux** remboursements chez le prestataire, puis deux écritures identiques **[PoC-04]** | F-06 |
| Crash entre ⑤ et ⑥ | argent rendu, accès/commande intacts ; aucun journal intermédiaire ⇒ rien ne permet de le détecter | F-06 |
| ⑥ ignore `payoutId` | une ligne déjà réservée par un retrait est annulée mais reste rattachée au retrait ; `markPaid` la repasse `paid` **[PoC-07]** | F-07 |
| ④ | aucun remboursement possible avec CinetPay, FeexPay, PawaPay, OpenPay ; aucun enregistrement de remboursement externe | F-04 |
| Remboursement partiel | non géré (documenté) | — |

---

## Flux 5 — Opérations administratives financières

| Opération | Contrôle d'accès | Concurrence | Piste d'audit |
|---|---|---|---|
| `refund` | `@Roles('admin')` | ✘ F-06 | `activity_logs` (hors TX) |
| `PATCH /admin/orders/:id/status` | `@Roles('admin')` ; refuse `paid` et `refunded` ✔ | lecture puis `update` sans condition (dernier écrit gagne) | `activity_logs` |
| `approve/reject/markPaid` retrait | `@Roles('admin')` | ✘ F-08 (lecture-puis-écriture) | `activity_logs` |
| Règles de commission | admin plateforme / tenant selon route | non analysé en profondeur | `old/new_values` |
| Configuration des prestataires | `@Roles('admin')`, identifiants chiffrés | non analysé | à vérifier |
| Mode « super-admin » (`SYSTEM_CONTEXT`) | contexte plateforme pour tous les webhooks et traitements internes | — | — |

Observations transverses : (i) les écritures `activity_logs` sont **hors** transaction financière (une panne les perd sans annuler l'opération) ; (ii) la RLS autorise la suppression de `orders`, `payments`, `sale_distributions` en contexte plateforme (migrations `20260823020200`, `…0400`) — aucune immuabilité, F-13.

---

## Flux 6 — Reversements aux tenants (`payouts`)

```
 sale_distributions: available ─(payout.request: updateMany payoutId=:id, atomique)─▶ réservée
 payouts: pending ─approve─▶ approved ─markPaid─▶ paid
              └────────────────reject──────────────▶ cancelled  (lignes libérées: payoutId=null)
```

| Point | Constat |
|---|---|
| Réservation | ✔ `updateMany` conditionné par `payoutId: null` (`payouts.service.ts:189-193`), TX unique, rollback si seuil non atteint. Deux demandes concurrentes ne réservent pas deux fois la même ligne. |
| Montant | calculé après coup (`'0.01'` provisoire dans la TX, `:175-186`) — correct car jamais visible hors TX ; `chk_payouts_amount` impose > 0. |
| Délai de rétention | optionnel (`payoutDelayDays`) ; sans lui, une vente est `available` immédiatement, **avant** la fenêtre de remboursement possible. |
| Ventes physiques | `available` dès le paiement, avant toute expédition. |
| Remboursement ultérieur | ✘ F-07. |
| Concurrence admin | ✘ F-08. |
| Pilotes de payout (FeexPay, PawaPay, Fake) | présents mais **non câblés** au flux (mode manuel) ; `markPaid` ne prouve rien auprès d'un prestataire (confiance dans la saisie de l'admin). |

---

## Flux 7 — Authentification et sessions (flux critique de sécurité)

```
 register ─Turnstile─▶ user+role (TX) ─▶ e-mail de vérification
 login(email,pwd) ─Turnstile─▶ [mot de passe OK] ─▶ OTP envoyé ─▶ {status: otp_required}
 login/otp(email,code) ─▶ session            ← ne vérifie PAS que login(email,pwd) a réussi        ✘ F-05
 login/otp/resend(email) ─▶ nouveau code       ← ni mot de passe ni Turnstile                        ✘ F-05
```

| Point | Constat |
|---|---|
| Stockage | session et OTP hachés (SHA-256) ✔ ; sessions 30 j ; révocation au changement de mot de passe ✔ |
| Limitation | `LoginThrottleService` : `isBlocked` puis `hit` séparés ⇒ contournable en rafale (40/40 évaluées, **[PoC-08]**) |
| Énumération | `login` ✔ message uniforme ; `register` ✘ 409 explicite (F-19) |
| CSRF | `OriginGuard` global + `SameSite=lax` ✔ ; les relais Next.js réinjectent `Origin` si absent (F-20) |

---

## Synthèse des invariants à faire porter par la base (voir F-13)

1. `UNIQUE (order_id) WHERE status='successful'` sur `payments` (détection de surpaiement).
2. `payments.expected_amount = orders.total_amount` à la création du paiement (trigger/contrainte différée).
3. `orders.total_amount = Σ order_items.line_total`.
4. `payouts.amount = Σ sale_distributions.author_net_amount` des lignes réservées, vérifié avant `markPaid`.
5. Un journal financier **append-only** (`ledger_entries`) alimenté dans chaque TX : vente, frais, commission, remboursement, reversement — base de la réconciliation quotidienne.
