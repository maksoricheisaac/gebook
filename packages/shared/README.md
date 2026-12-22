# `@gebook/shared`

Code partagé par le site public (`web/`) et le back-office (`admin/`).

## Pourquoi ce paquet existe

Les deux applications Next.js sont volontairement séparées : elles ne
partagent ni bundle, ni `node_modules`, ni conteneur. Jusqu'à l'extraction,
elles partageaient en revanche **vingt-quatre fichiers physiquement
dupliqués** — mêmes règles de transition de commande, mêmes types d'API,
mêmes libellés de statut, en deux copies.

Cette duplication était tenue par un script de parité
(`admin/scripts/check-shared-parity.mjs`) qui comparait seize de ces fichiers
octet pour octet et faisait échouer la CI à la moindre divergence. Ce filet a
rempli son office, mais il avait deux défauts : il ne corrigeait rien, et il
était incomplet — `cart-shared.ts` et `crop-image.ts` étaient dupliqués à
l'identique sans y figurer. Le paquet remplace le filet par l'absence de
duplication, et le script a été supprimé.

## Organisation

| Dossier       | Contenu                                                        |
| ------------- | -------------------------------------------------------------- |
| `src/domain/` | Types et règles métier : statuts, transitions, libellés, API.    |
| `src/utils/`  | Fonctions pures sans notion de domaine : formatage, slugs, `cn`. |

`utils/` ne peut pas dépendre de `domain/` — la règle est exécutable
(`pnpm run lint:arch`), reportée depuis la configuration de `web/`.

## Ce qui n'est volontairement PAS ici

**`session-cookie.ts`.** C'est le seul fichier qui *doit* différer entre les
deux applications : c'est lui qui cloisonne la session d'administration
(`__Host-gebook_admin_session`) de celle du site public
(`__Host-gebook_session`). Le mutualiser reviendrait à défaire la séparation.
Chaque application en garde donc sa propre copie, dans `src/lib/shared/`.

**Les composants React.** Ils dépendent de `components/ui/` et du thème de
chaque application. Seules les fonctions et les types sont partagés.

## Consommation

Les sous-chemins sont exportés en TypeScript brut, sans étape de compilation :
Turbopack transpile automatiquement les paquets d'un workspace pnpm.

```ts
import type { WorkStatus } from "@gebook/shared/domain/work-status";
import { formatPrice } from "@gebook/shared/utils/format";
```
