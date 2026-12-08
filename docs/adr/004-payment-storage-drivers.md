# ADR-004 — Abstraction par pilotes pour les paiements et le stockage de fichiers

- **Statut** : Acceptée
- **Date** : 2026-10 (formalisée en ADR lors de l'audit)

## Contexte

L'application doit prendre en charge plusieurs prestataires de paiement Mobile Money / carte (FeexPay, CinetPay, OpenPay, PawaPay, Fake en dev/test) ainsi que deux modes de stockage (système de fichiers local en dev, Cloudflare R2 / S3 en production).

## Décision

Seules les frontières soumises à une variabilité technique externe utilisent le pattern **Port / Driver** :

- `PaymentDriver` et `PayoutDriver` dans `src/modules/payments/drivers/` (résolus dynamiquement par `PaymentsService` selon la configuration chiffrée en base via `EncryptionService`).
- `StorageDriver` dans `src/modules/files/` (`LocalStorageDriver` vs `R2StorageDriver`, sélectionné via `STORAGE_DRIVER`).

## Conséquences

- **Positif** : l'ajout d'un prestataire ou d'un backend de stockage n'exige aucune branche conditionnelle dans le cœur métier.
- **Sobriété** : les autres domaines conservent une injection directe sans interfaces superflues.
