/**
 * Frontières de couches du frontend, rendues exécutables.
 *
 * `src/lib/` est rangé par **frontière d'exécution**, pas par thème (ADR 002,
 * `src/lib/README.md`) : `server/` ne tourne que sur le serveur Next, `api/` que
 * dans le navigateur, `actions/` sont des Server Actions, `shared/` est
 * isomorphe et `utils/` purement calculatoire. Ces règles figent ce classement.
 *
 * Elles sont un cliquet, pas une dette : vérifié à l'écriture, aucune n'était
 * violée. Elles n'ont donc rien à rattraper — elles empêchent la première
 * entorse.
 *
 * La règle la plus dangereuse du dossier — « ne jamais importer `lib/server/`
 * depuis un composant client » — n'est PAS ici : elle dépend de la directive
 * `"use client"`, c'est-à-dire du *contenu* d'un fichier, que
 * `dependency-cruiser` ne lit pas. Elle est vérifiée par
 * `scripts/check-client-server-boundary.mjs`, et les deux sont enchaînés dans
 * `pnpm run lint:arch`.
 */

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Aucune dépendance circulaire entre fichiers.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-pure-to-oriented',
      severity: 'error',
      comment:
        "`shared/` est isomorphe et `utils/` est pur : ils tournent des deux côtés, " +
        "donc ils ne peuvent dépendre d'aucun code orienté serveur ou navigateur. " +
        "Un import de `server/` depuis `shared/` casse le build dès qu'un composant " +
        'client touche à ce fichier.',
      from: { path: '^src/lib/(shared|utils)/' },
      to: { path: '^src/lib/(server|api|actions)/' },
    },
    {
      name: 'no-utils-to-shared',
      severity: 'error',
      comment:
        "`utils/` ne contient que des fonctions pures, sans notion de domaine. " +
        "Dépendre de `shared/` y ferait entrer des types métier : la pureté ne " +
        "remonte pas. Si une fonction a besoin d'un type de `shared/`, elle " +
        'appartient à `shared/`.',
      from: { path: '^src/lib/utils/' },
      to: { path: '^src/lib/shared/' },
    },
    {
      name: 'no-ui-to-network',
      severity: 'error',
      comment:
        "`components/ui/` sont des primitives de présentation réutilisables. " +
        "Une primitive qui sait appeler le réseau n'est plus réutilisable : elle " +
        'impose son origine de données à tous ses usages.',
      from: { path: '^src/components/ui/' },
      to: { path: '^src/lib/(server|api|actions)/' },
    },
    {
      name: 'no-server-to-browser',
      severity: 'error',
      comment:
        "`lib/server/` tourne sur le serveur Next ; `lib/api/` est le client " +
        "navigateur (`fetch` avec cookies du navigateur). Les mélanger produirait " +
        'une requête sans cookie de session, et un 401 difficile à diagnostiquer.',
      from: { path: '^src/lib/server/' },
      to: { path: '^src/lib/api/' },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules'] },
    exclude: { path: ['\.test\.tsx?$', '^\.next/'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['main', 'types', 'typings'],
    },
  },
};
