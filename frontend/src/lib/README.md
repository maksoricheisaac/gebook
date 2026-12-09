# Organisation de `src/lib/`

Chaque fichier est rangé selon sa frontière d'exécution :

- `api/` — Clients HTTP navigateur (`"use client"`, appels vers `/api/*`).
- `actions/` — Server Actions Next.js (`"use server"`).
- `server/` — Lecture serveur uniquement (`next/headers`, `cookies()`, `apiFetch`). **Ne jamais importer depuis un composant client** — règle désormais vérifiée par `pnpm run lint:arch`, et bloquante en CI : voir la fin de ce document.
- `shared/` — Types API centralisés (`api-types.ts`), schémas et constantes isomorphes sans I/O ni JSX.
- `utils/` — Utilitaires purs (formatage, slug, texte riche, image).

---

## Ces frontières sont exécutables

`pnpm run lint:arch` enchaîne deux contrôles, parce qu'aucun des deux ne couvre
l'autre.

**1. `dependency-cruiser` (`.dependency-cruiser.cjs`)** — les règles qui
s'expriment par chemin :

| Règle | Interdit | Pourquoi |
|---|---|---|
| `no-circular` | tout cycle entre fichiers | — |
| `no-pure-to-oriented` | `shared/`, `utils/` → `server/`, `api/`, `actions/` | ce qui tourne des deux côtés ne peut dépendre d'un seul |
| `no-utils-to-shared` | `utils/` → `shared/` | la pureté ne remonte pas : une fonction qui a besoin d'un type métier appartient à `shared/` |
| `no-ui-to-network` | `components/ui/` → `server/`, `api/`, `actions/` | une primitive qui sait appeler le réseau impose son origine de données à tous ses usages |
| `no-server-to-browser` | `server/` → `api/` | `api/` est le client navigateur ; les mélanger donne une requête sans cookie, et un 401 opaque |

**2. `scripts/check-client-server-boundary.mjs`** — la règle la plus dangereuse,
celle de la première ligne de ce document : **aucun composant client n'atteint
`server/`, même indirectement.** Elle n'est pas dans `dependency-cruiser` parce
qu'elle dépend des directives `"use client"` / `"use server"`, donc du contenu
des fichiers et non de leur chemin — ni `dependency-cruiser` ni ESLint ne
peuvent l'exprimer.

Le script s'arrête à toute frontière `"use server"` : un composant client qui
importe une Server Action est le motif Next normal, le bundler y substitue un
stub RPC. Il ignore aussi les imports de *type* seuls, que TypeScript efface.
Sans ces deux coupures il signalait 21 violations, toutes fausses.

Si ce contrôle échoue, il affiche la chaîne d'imports complète et les trois
issues possibles : passer la donnée en props depuis un composant serveur, passer
par une Server Action, ou passer par `api/` et le relais BFF.
