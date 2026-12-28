# Contribuer à GeBook

Ce document décrit les conventions **déjà appliquées** dans le dépôt. Il ne les
invente pas : elles ont été relevées dans le code et l'historique Git. Pour
comprendre l'architecture avant d'y toucher, lire
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Pour installer et démarrer le
projet, le [`README.md`](README.md).

## Avant de commencer

```bash
nvm use                 # Node 24, la version des images Docker et de la CI
pnpm install            # à la racine : web/, admin/ et packages/shared
pnpm --dir api install   # api/ garde son propre verrou
```

`web/`, `admin/` et `packages/shared` forment un **espace de travail pnpm** dont
la racine est ce dossier : un seul `pnpm-lock.yaml`. Les commandes se lancent
depuis la racine avec `--filter` :

```bash
pnpm --filter web lint
pnpm --filter admin run typecheck
pnpm --filter @gebook/shared test
```

`api/` reste un projet pnpm **indépendant**, avec son propre verrou : ses
commandes se lancent depuis `api/`.

Le code commun aux deux applications Next.js vit dans `@gebook/shared`
([`packages/shared/`](packages/shared/)) : une règle métier modifiée l'est une
seule fois. Deux exceptions délibérées — `session-cookie.ts`, qui **doit**
différer parce qu'il cloisonne les sessions, et `rich-text-editor.tsx`, dont les
deux versions n'exposent pas la même barre d'outils.

Les primitives d'interface vivent elles aussi dans `@gebook/shared`
([`packages/shared/src/ui/`](packages/shared/src/ui/)) : dix-neuf des vingt et un
fichiers de `src/components/ui/` étaient des copies **au octet près** entre
`web/` et `admin/`, et le design system validé de décembre 2026 impose un seul
bouton, un seul badge et un seul tableau pour les quatre expériences.

> **Ajouter une primitive.** `shadcn add` écrit dans `src/components/ui/` de
> l'application courante, parce que c'est ce que désigne `components.json`.
> Déplacez le fichier obtenu dans `packages/shared/src/ui/` et importez-le par
> `@gebook/shared/ui/<nom>`, sauf si la primitive doit réellement différer
> d'une application à l'autre — auquel cas dites en commentaire *pourquoi*.

## Les quatre commandes qui décident

Une modification n'est terminée que lorsque ces commandes passent, dans chaque
paquet qu'elle touche :

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Depuis la racine, pour tout l'espace de travail à la fois :

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Le dépôt est à **zéro erreur et zéro avertissement** sur `lint` et `typecheck`
des deux côtés. Ce n'est pas un objectif, c'est l'état actuel : un avertissement
ajouté est une régression. En particulier, le React Compiler **renonce à
compiler un composant entier** lorsqu'il rencontre une API qu'il ne sait pas
mémoïser — ce qui désactive silencieusement les règles en aval. Un avertissement
`react-hooks/incompatible-library` masque donc potentiellement de vraies
erreurs.

La suite e2e du backend écrit réellement en base. Avant de la lancer, lire la
section « La suite e2e écrit réellement en base » du [`README.md`](README.md) :
elle exige une base migrée **et semée**, et `TEST_DATABASE_URL` est le moyen de
viser une base jetable.

## Branches

```text
main        ← production
develop     ← intégration, cible par défaut des branches de fonctionnalité
feature/*   ← une branche par chantier
```

Partir de `develop`, nommer la branche `feature/<sujet-en-tirets>`, et ouvrir la
pull request vers `develop`. `main` ne reçoit que des fusions depuis `develop`.

## Messages de commit

Conventional Commits, avec une portée quand elle est évidente :

```text
feat(payments): ajouter le pilote pay-in SasPay (Mobile Money et carte)
fix(payouts): corriger la course sur la reservation de solde et le mode manuel
chore: mettre a jour le favicon et ajouter le statut du projet
```

- **Types utilisés** : `feat`, `fix`, `chore`.
- **Portées observées** : le nom du module concerné — `payments`, `payouts`,
  `preview`, `auth`, `team`, `catalog`, `security`, `infra`, `ci`.
- **Sujet en français, à l'impératif, sans accents et sans point final.**
  L'absence d'accents dans les sujets de commit est la pratique du dépôt ;
  les accents restent la règle partout ailleurs (code, commentaires, docs).

## Hooks de pré-commit

`husky` et `lint-staged` tournent sur les fichiers indexés : ESLint `--fix` puis
Prettier, séparément pour `api/`, `web/` et `admin/` (voir
[`.lintstagedrc.mjs`](.lintstagedrc.mjs)). Ne jamais contourner un hook en
échec : il signale ce que la CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) refusera de toute façon.

## Conventions de code

Ces règles viennent du [`README.md`](README.md) et sont tenues sans exception :

- **Anglais technique, français utilisateur.** Classes, méthodes, tables et
  colonnes en anglais ; URL, libellés, messages d'erreur et documentation en
  français.
- **URL publiques en français** (`/livres/{slug}`), **API en anglais**
  (`/works/:slug`).
- **Les commentaires expliquent le *pourquoi*, jamais le *quoi*.** Le typage
  TypeScript décrit déjà la forme ; un commentaire sert à retenir une décision,
  une conséquence non évidente, ou la raison d'un choix contre-intuitif. C'est
  la convention la plus précieuse du dépôt — la respecter.
- **Pas de couche `repositories/` au-dessus de Prisma, pas de module par
  table.**
- Aucune donnée métier en dur : les données de développement vivent uniquement
  dans `api/prisma/seed.ts`.

## Règles de dépendance

Figées par `pnpm run lint:arch`, bloquant en CI — ce ne sont pas des
conventions de bonne volonté :

```text
main.ts → app.module.ts → modules/*
modules/*  →  common, config, prisma, generated      toujours permis
modules/*  →  modules/<autre>                         permis, déclaré dans le .module.ts
modules/A  ↔  modules/B                               INTERDIT (cycle entre modules)
common, config, prisma  →  modules/*                  INTERDIT
```

`lint:arch` enchaîne deux contrôles, parce qu'aucun des deux ne couvre l'autre :

1. `dependency-cruiser` — cycles entre **fichiers**, et l'interdiction faite à
   `common`/`config`/`prisma` de dépendre d'un module.
2. `scripts/check-module-cycles.mjs` — cycles entre **dossiers de module**. La
   règle `no-circular` ne les voit pas : deux modules peuvent se référencer
   mutuellement sans qu'aucun fichier ne boucle, et c'est exactement ce que le
   dépôt a connu pendant des mois sous un « 0 violation » rassurant.

Si ce second contrôle échoue, la cause est presque toujours la même : une
primitive partagée (un type, un jeu de constantes) rangée dans le module qui l'a
vue naître. Elle appartient à `src/common/`, qui ne dépend d'aucun module.

`src/common/` est une **feuille** : du code dont tout le monde dépend et qui ne
dépend d'aucun module métier. Si un fichier de `common/` a besoin d'importer
depuis `modules/`, c'est le signe qu'il n'appartient pas à `common/`.

Le dépôt n'a **aucune dépendance circulaire**, dans les deux applications. Si un
import en crée une, la bonne réponse est presque toujours d'extraire le type ou
la constante partagée dans un fichier feuille, pas d'ajouter une indirection.

### Côté frontend

Le frontend a son propre `pnpm run lint:arch`, également bloquant en CI. Les
règles suivent le découpage de `src/lib/` par frontière d'exécution, décrit dans
[`web/src/lib/README.md`](web/src/lib/README.md) :

```text
shared/, utils/  →  server/, api/, actions/      INTERDIT (l'isomorphe ne dépend de rien d'orienté)
utils/           →  shared/                      INTERDIT (la pureté ne remonte pas)
components/ui/   →  server/, api/, actions/      INTERDIT (une primitive ne connaît pas le réseau)
server/          →  api/                          INTERDIT (le serveur n'appelle pas le client HTTP du navigateur)
"use client"     →  server/                       INTERDIT (frontière BFF, ADR 005)
A                ↔  B                             INTERDIT (cycle, comme côté backend)
```

`@gebook/shared` applique la même logique à son propre découpage, avec son
`pnpm run lint:arch` :

```text
utils/           →  domain/                       INTERDIT (la pureté ne remonte pas)
utils/, domain/  →  ui/                           INTERDIT (le domaine ignore l'interface)
```

La seconde garde `domain/` et `utils/` importables par l'API NestJS et par un
test unitaire, sans embarquer React.

La dernière règle est la plus importante et la seule qu'aucun outil du marché ne
sait exprimer : elle dépend de la directive `"use client"`, c'est-à-dire du
*contenu* d'un fichier, que ni `dependency-cruiser` ni ESLint ne peuvent lire
dans une règle de dépendance. `scripts/check-client-server-boundary.mjs` s'en
charge : il remonte le graphe depuis chaque composant client jusqu'à
`src/lib/server/`, en s'arrêtant aux fichiers `"use server"` — un composant
client qui importe une Server Action est normal, le compilateur y substitue un
appel distant, et c'est donc une coupure légitime du parcours.

Si ce contrôle échoue, la correction n'est jamais d'ajouter `"use server"` pour
faire taire l'outil : c'est de déplacer la lecture côté serveur, dans une Server
Action ou une route du relais BFF.

## Sécurité — règles non négociables

Reprises du [`README.md`](README.md), à ne jamais relâcher :

- `passwordHash` et `storagePath` n'apparaissent dans **aucun** DTO de réponse ;
- aucune trace d'exception ne sort dans une réponse HTTP ;
- les fichiers privés des œuvres ne sont jamais placés dans `web/public/`
  ni servis par une URL statique ;
- le droit d'accès à un livre vient de `reader_library`, jamais de `orders` ;
- les webhooks de paiement sont vérifiés, enregistrés avant traitement, et
  rendus idempotents par la contrainte unique de la base.

S'y ajoute une règle d'outillage : la CI bloque sur tout avis `high` ou
`critical` touchant une dépendance de production
(`pnpm audit --prod --audit-level high`). Les deux applications sortent
aujourd'hui à zéro avis.

## Tests

- **Backend** : tests unitaires `*.spec.ts` **à côté du code testé**, suites
  d'API `test/*.e2e-spec.ts`. Les doublures vivent dans `test/support/`.
- **Frontend** : tests `*.test.ts(x)` à côté du code testé, exécutés par Vitest.
  Les fonctions pures et les schémas se testent ici ; tout ce qui traverse le
  réseau relève des suites e2e de l'API.
- Pour les **commissions et les paiements**, les tests précèdent
  l'implémentation. Ce n'est pas une préférence de style : ce sont les deux
  domaines où une erreur se compte en argent.
- Une suite e2e doit être **rejouable** : son nettoyage passe par
  `test/support/reset-test-users.ts`, qui supprime les dépendances en
  `ON DELETE RESTRICT` avant les comptes, et elle supprime les tenants, œuvres
  et auteurs qu'elle a créés.

## Où ajouter une fonctionnalité

Voir la recette numérotée du §8 de
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#8-où-ajouter-une-fonctionnalité) :
une route d'API, un domaine métier, un changement de schéma, un prestataire de
paiement, un écran de back-office.
