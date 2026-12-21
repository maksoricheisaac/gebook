-- SasPay devient le seul moyen de paiement de la plateforme.
--
-- Les pilotes CinetPay, FeexPay, OpenPay et PawaPay ont été retirés du code.
-- Une base déjà déployée garde pourtant leurs lignes dans `payment_providers`,
-- et `PaymentsService.resolveProvider()` n'écarte que les prestataires
-- `deleted_at IS NOT NULL` ou de statut non `active` : sans cette migration, un
-- lecteur pourrait encore ouvrir un paiement sur un prestataire dont plus aucun
-- pilote n'existe, et récolter un 503 au lieu d'une page de paiement.
--
-- Suppression douce (`deleted_at`) et non `DELETE` : les paiements,
-- reversements et événements déjà enregistrés les référencent par clé
-- étrangère. L'historique comptable reste intact et lisible.
UPDATE "payment_providers"
SET "status" = 'inactive',
    "deleted_at" = NOW(),
    "updated_at" = NOW()
WHERE "code" IN ('cinetpay', 'feexpay', 'openpay', 'pawapay', 'chariow', 'mtn_momo')
  AND "deleted_at" IS NULL;

-- Le prestataire par défaut est un réglage métier, modifiable sans
-- redéploiement. S'il désigne un prestataire qui vient de disparaître, le
-- laisser en place ferait échouer tout nouveau paiement : il est repointé sur
-- SasPay, et seulement dans ce cas — un réglage déjà correct, ou pointant sur
-- le pilote de simulation en développement, n'est pas touché.
UPDATE "settings"
SET "setting_value" = 'saspay',
    "updated_at" = NOW()
WHERE "setting_key" = 'default_payment_provider'
  AND "setting_value" IN ('cinetpay', 'feexpay', 'openpay', 'pawapay', 'chariow', 'mtn_momo');

-- Les identifiants chiffrés des prestataires retirés n'ont plus aucun usage :
-- les garder, c'est conserver des secrets déchiffrables sans raison. Les
-- prestataires eux-mêmes restent en base (ci-dessus) pour l'historique.
DELETE FROM "payment_provider_credentials"
WHERE "payment_provider_id" IN (
  SELECT "id" FROM "payment_providers"
  WHERE "code" IN ('cinetpay', 'feexpay', 'openpay', 'pawapay', 'chariow', 'mtn_momo')
);
