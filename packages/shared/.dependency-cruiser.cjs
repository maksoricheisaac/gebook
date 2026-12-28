/**
 * Report de la règle `no-utils-to-shared` de `web/.dependency-cruiser.cjs`.
 *
 * Elle y portait sur `src/lib/utils/` et `src/lib/shared/`. Ces deux dossiers
 * ayant quitté `web/`, la règle n'y matchait plus rien : sans ce fichier,
 * l'extraction aurait silencieusement supprimé une garantie d'architecture au
 * lieu de la déplacer.
 *
 * `shared/` est devenu `domain/` ici : dans un paquet qui ne contient *que* du
 * code partagé, « shared » ne distinguait plus rien.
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
      name: 'no-utils-to-domain',
      severity: 'error',
      comment:
        "`utils/` ne contient que des fonctions pures, sans notion de domaine. " +
        "Dépendre de `domain/` y ferait entrer des types métier : la pureté ne " +
        "remonte pas. Si une fonction a besoin d'un type de `domain/`, elle " +
        'appartient à `domain/`.',
      from: { path: '^src/utils/' },
      to: { path: '^src/domain/' },
    },
    {
      name: 'no-logic-to-ui',
      severity: 'error',
      comment:
        "`utils/` et `domain/` doivent rester utilisables hors navigateur : " +
        "l'API NestJS et les tests unitaires les importent sans React. Une " +
        'dépendance vers `ui/` y ferait entrer un composant, donc React et tout ' +
        "son arbre de rendu. Le sens de lecture est à sens unique : l'interface " +
        'connaît le domaine, le domaine ignore l’interface.',
      from: { path: '^src/(utils|domain)/' },
      to: { path: '^src/ui/' },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules'] },
    exclude: { path: ['\\.test\\.tsx?$'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
