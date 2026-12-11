# Intégration SasPay (encaissement et reversement Mobile Money)

SasPay est le **seul** prestataire de paiement de la plateforme. Les pilotes
CinetPay, FeexPay, OpenPay et PawaPay ont été retirés ; seul subsiste, à côté de
SasPay, le pilote `fake` de simulation, inactif en production.

Pilotes :

- `backend/src/modules/payments/drivers/saspay-payment.driver.ts` (encaissement)
- `backend/src/modules/payments/drivers/saspay-payout.driver.ts` (reversement)
- `backend/src/modules/payments/drivers/saspay-http.ts` (client HTTP partagé :
  idempotence, enveloppe de réponse, vérification de signature)

Code prestataire : `saspay` pour les deux. Ils s'insèrent dans l'architecture
existante `PaymentsController → PaymentsService → PaymentDriver` ; aucun appel
SasPay n'est fait ailleurs. **Le frontend ne reçoit jamais la clé API ni le
secret de signature.**

Référence : `https://api.saspay.me/api/v1`, décrite par
`/api-reference/openapi.json`. Aucun endpoint, champ, statut ou événement hors
de cette spécification n'est utilisé.

> ⚠ **Statut de validation : NON validé de bout en bout.** Aucun compte
> marchand SasPay permettant une vraie transaction n'était disponible pendant
> cette intégration. Tout ce qui est testé l'est avec des **mocks**
> (`saspay-payment.driver.spec.ts`, `saspay-payout.driver.spec.ts` : 45 cas).
> Aucun test ne prouve qu'un paiement réel aboutit. La liste des vérifications
> à faire sur un vrai compte est au § 7.

## 1. Ce que l'humain fait, hors du code

Dans le tableau de bord `app.saspay.me`, section Développeur :

1. Compléter le KYC et créer le marchand.
2. Générer une clé `sk_test_...` (développement), puis `sk_live_...`
   (production).
3. Créer le webhook sur `<URL publique de l'API>/webhooks/saspay`, s'abonner
   aux événements `transaction.*`, et **copier immédiatement le
   `signing_secret`** : SasPay ne l'affiche qu'une fois.
4. **Whitelister l'IP du serveur** si des reversements sont prévus. Sans elle,
   `POST /payouts/initialize/` répond `403 ip_not_whitelisted` quelle que soit
   la validité de la clé. L'encaissement, lui, n'est pas concerné.

Webhooks : création, modification et renvoi manuel sont **exclusivement** dans
le tableau de bord. L'API ne permet que de lister et lire.

## 2. Configuration

Deux sources, dans cet ordre : `payment_provider_credentials` (chiffré
AES-256-GCM, saisi depuis Superadmin → Paiements → Configurer), puis repli sur
l'environnement.

| Variable | Champ Superadmin | Rôle |
|---|---|---|
| `SASPAY_API_URL` | URL de l'API | `https://api.saspay.me/api/v1` (HTTPS obligatoire en production) |
| `SASPAY_API_KEY` | Clé API | **Secret.** `sk_test_...` / `sk_live_...` |
| `SASPAY_WEBHOOK_SECRET` | Secret de signature | **Secret.** Distinct de la clé API ; ne sert qu'à vérifier `X-Webhook-Signature` |
| `SASPAY_COUNTRY` | Pays du compte marchand | ISO 2 lettres (ex. `CG`). Requis par `softpay` |
| `SASPAY_NETWORK` | Réseau par défaut | Ex. `mtn_cg`, si la requête n'en précise pas |
| `SASPAY_FEE_CHARGE_MODE` | Traitement des frais | `ADD_ON` ou `DEDUCTED`. Vide : configuration du marchand |
| `PAYMENT_ENV` | — | `sandbox` ou `production` |
| `PAYIN_PROVIDER` / `PAYOUT_PROVIDER` | — | `saspay` pour l'utiliser par défaut |

Les valeurs sont validées au démarrage
(`config/validators/saspay-env.validator.ts`). En particulier, une clé
`sk_live_...` **fait échouer le démarrage** hors production : une clé de
production branchée sur une installation de développement encaisserait de vrais
paiements.

Le prestataire doit être `active` dans `payment_providers` et désigné par le
réglage `default_payment_provider` (Superadmin → Paiements → Par défaut).

## 3. Tests

```bash
cd backend
npx jest src/modules/payments src/config   # pilotes, erreurs, idempotence, env
npx jest                                   # toute la suite
```

## 4. Encaissement

1. `POST /payments { orderNumber, customerPhone?, providerChannel? }` — le
   montant vient **toujours de la commande**, jamais du client.
2. Contrôles serveur : propriétaire de la commande, statut, prestataire actif.
3. Idempotence : une tentative `initialized`/`pending` existante est renvoyée
   telle quelle, et une contrainte unique partielle en base
   (`uq_payments_in_flight`) protège des requêtes concurrentes.
4. Le pilote valide le réseau, le téléphone (format international, chiffres
   seuls après normalisation de `+242 …` / `00242…`) et le nom du lecteur, puis
   appelle `POST /payments/softpay/` avec un `Idempotency-Key` issu de
   `payments.idempotency_key`.
5. Le montant part en **chaîne décimale** (`"2500.00"`), jamais en flottant.
6. L'identifiant SasPay est stocké (`providerTransactionId`) ; statut local
   `pending`. **`PENDING` n'est jamais un paiement réussi.**

`checkout_url` est **vide** sur un push direct (MTN Bénin…) mais **non vide**
sur Wave, Orange Money, Djamo ou carte. Dans ce second cas, le lecteur doit y
être redirigé, sinon aucun paiement n'a lieu : le champ est remonté tel quel et
le panneau de règlement affiche le lien de reprise.

**Aucun retry d'initiation.** Timeout, erreur réseau, 5xx, réponse illisible ou
`409` d'idempotence = issue **incertaine** : la tentative n'est jamais marquée
`failed`, et le service interroge le statut au lieu de réémettre.

Le lecteur doit avoir un prénom **et** un nom sur son compte : SasPay exige
`first_name` et `last_name`. Un nom absent fait refuser la demande avec un
message explicite — jamais remplacé par un substitut fabriqué, qui se
retrouverait dans un rapprochement bancaire.

### Choix de l'opérateur

`GET /payments/channels` renvoie les réseaux actifs, lus chez SasPay
(`GET /networks/`). **Aucun code d'opérateur n'est écrit en dur**, ni côté
backend ni côté frontend : il dépend du compte marchand et des pays ouverts.
Un prestataire sans choix d'opérateur (la simulation) renvoie une liste vide, et
l'écran n'affiche alors aucun sélecteur.

## 5. Notifications (webhooks)

`POST /webhooks/saspay`, sans authentification de session : un prestataire n'a
ni cookie ni navigateur. La seule authentification recevable est la signature du
message, vérifiée sur le corps **brut**.

Dans cet ordre, et l'ordre compte :

1. **Âge** : `X-Webhook-Timestamp` à plus de 300 s de l'horloge serveur →
   refusé. Sans ce contrôle, une notification authentique capturée puis rejouée
   garde une signature valide.
2. **Signature** : HMAC SHA-256 de `{timestamp}.{corps brut}`, clé =
   `signing_secret`, comparaison en **temps constant**.
3. **Famille d'événement** : SasPay envoie tous les événements abonnés à la même
   URL ; un `wallet_transfer.*`, un `settlement.*` ou le `webhook.test` du
   tableau de bord est enregistré puis écarté, sans interroger l'API pour rien.
4. **Vérification serveur-à-serveur** : `GET /payments/{id}/verify/`. La
   signature prouve l'émetteur, pas la fraîcheur du statut. Le statut porté par
   le corps n'est **jamais** utilisé tel quel, même signé.

SasPay ne fournit aucun identifiant d'événement, ni en en-tête ni dans le corps.
L'identifiant est donc dérivé de la transaction et de son statut confirmé
(`<id>:<statut>`) : les livraisons répétées — SasPay en tente cinq — produisent
la même valeur, que la contrainte d'unicité sur `payment_events.event_id`
transforme en idempotence réelle, en base et non en mémoire.

### Montants et comptabilité

`paidAmount` reçoit `requested_amount`, le montant demandé et confirmé réglé.
Ni `debited_amount` ni `net_amount`, et c'est délibéré : tous deux varient selon
`fee_charge_mode` (en `ADD_ON` le payeur débourse `montant + frais`, en
`DEDUCTED` le marchand reçoit `montant − frais`), si bien que les comparer au
total de la commande ferait échouer le contrôle d'écart sur un paiement
parfaitement valide. `client_fee` alimente `payments.provider_fee`, et la
réponse complète de `verify` est conservée dans `payment_events.payload` : rien
n'est perdu pour la comptabilité.

## 6. Reversement

`POST /payouts/initialize/`, avec `Idempotency-Key`. Trois différences imposées
par SasPay :

- **Aucune conversion automatique** : la devise doit correspondre au pays du
  bénéficiaire, sinon `422 currency_country_mismatch`. Le pays transmis est
  celui du bénéficiaire, jamais celui du compte marchand.
- **IP whitelistée obligatoire** (voir § 1).
- **Idempotence vitale** : une nouvelle tentative sans la même clé envoie un
  **second** virement au bénéficiaire.

Le virement bancaire n'est pas supporté : `recipient` n'accepte qu'un `msisdn`
dans la spécification, aucun IBAN. Statut via `GET /payouts/{id}/verify/` ;
`pending` y est un état normal et durable, jamais un échec.

GeBook n'expose **aucune** route pour les notifications de reversement.
`SasPayPayoutDriver.parseWebhook()` remplit le contrat `PayoutDriver` et sera
prêt le jour où cette route existera.

## 7. Remboursement

**Non supporté.** La spécification OpenAPI de SasPay n'expose aucune route de
remboursement — vérifié endpoint par endpoint, et non supposé depuis une page de
documentation. `supportsRefund` vaut `false`, et `refund()` refuse explicitement
plutôt que de prétendre réussir.

## 8. À vérifier sur un vrai compte

Rien de ce qui suit n'a pu être exécuté ; tout reste à faire avec une clé
`sk_test_...` avant la production :

1. `GET /pricing/my-rates/` répond — c'est la sonde du bouton « Tester la
   connexion » du Superadmin. Y lire aussi quels réseaux exigent un OTP.
2. Un paiement `softpay` sur un réseau à push direct, puis `verify` jusqu'à un
   statut final.
3. Un paiement sur un réseau à `checkout_url` non vide (Wave, Orange, carte),
   pour confirmer la redirection.
4. L'événement `webhook.test` depuis le tableau de bord, pour valider la
   vérification de signature de bout en bout.
5. Un `transaction.success` réel, pour confirmer que `data.id` est bien
   l'identifiant attendu par `GET /payments/{payment_id}/verify/` — la
   documentation ne l'affirme pas explicitement. Si ce n'était pas le cas, le
   pilote refuse la notification avec un motif journalisé (jamais un succès
   fabriqué), et il suffirait de corriger `extractTransactionId()`.
6. Un reversement de petit montant, après whitelist de l'IP.
7. Les réseaux qui exigent un OTP : `POST /payments/{id}/confirm-otp/` n'est
   **pas** encore branché côté GeBook. À faire si un réseau visé l'impose.

Puis passer en `sk_live_...`, avec un petit montant pour le premier paiement
réel.
