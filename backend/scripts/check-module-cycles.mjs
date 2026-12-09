/**
 * Interdit les cycles de dépendances entre dossiers de `src/modules/`.
 *
 * POURQUOI UN SCRIPT PLUTÔT QU'UNE RÈGLE `dependency-cruiser`
 * La règle `no-circular` de `.dependency-cruiser.cjs` ne détecte que les cycles
 * entre *fichiers*. Deux modules peuvent donc se référencer mutuellement sans
 * qu'aucun fichier ne boucle — et c'est précisément ce que le dépôt a connu :
 * `commissions` et `activity-log` importaient tous deux une primitive rangée
 * dans `modules/tenants/`, tandis que `tenants` dépendait d'eux. L'outil
 * rapportait « 0 violation » (rapport d'audit 2026-12-08, D-03).
 *
 * `--collapse` ne suffit pas à corriger cela : vérifié, c'est une transformation
 * d'affichage appliquée APRÈS l'évaluation des règles, que ce soit en ligne de
 * commande ou déclarée dans `options`. `no-circular` ne voit jamais le graphe
 * réduit. D'où ces quelques lignes, qui lisent le graphe réduit sur l'entrée
 * standard et le vérifient elles-mêmes.
 *
 * POURQUOI CE CONTRÔLE COMPTE
 * Un cycle entre modules signifie qu'aucun des deux ne peut être lu, testé,
 * déplacé ni extrait sans l'autre. Il apparaît presque toujours de la même
 * façon : une primitive partagée (un type, un jeu de constantes) rangée dans le
 * module qui l'a vue naître au lieu de `src/common/`.
 *
 * Usage, depuis `pnpm run lint:arch` :
 *   depcruise src --config … --collapse "^src/modules/[^/]+/" --output-type json \
 *     | node scripts/check-module-cycles.mjs
 */

/**
 * Paires tolérées, chacune avec sa raison. Toute entrée ici est une dette
 * assumée et datée, pas une exception de confort : elle doit nommer pourquoi le
 * cycle n'est pas un vrai couplage, ou ce qui reste à faire pour le lever.
 */
const ALLOWED = [
  {
    pair: ['src/modules/activity-log/', 'src/modules/tenants/'],
    reason:
      "Artefact de granularité, pas un cycle réel : les deux sens portent sur des " +
      "fichiers disjoints. `tenants` dépend de `activity-log.service` (écrire une " +
      "entrée d'audit) ; en retour, seuls `admin-activity-log.{controller,module}` " +
      "— la surface de lecture du back-office — dépendent de `tenants` pour son " +
      "garde d'accès. Aucun cycle au niveau fichier, aucun au démarrage Nest. " +
      "Lever cette entrée demanderait de sortir la surface d'administration dans " +
      "son propre dossier de module : décision en attente (audit 2026-12-08, D-03).",
  },
];

const isAllowed = (a, b) =>
  ALLOWED.some(
    ({ pair }) =>
      (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a),
  );

const read = () =>
  new Promise((resolve, reject) => {
    let raw = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (raw += chunk));
    process.stdin.on('end', () => resolve(raw));
    process.stdin.on('error', reject);
  });

const raw = await read();

if (raw.trim() === '') {
  console.error(
    "check-module-cycles : rien reçu sur l'entrée standard. Ce script attend la " +
      'sortie JSON de depcruise ; voir le commentaire en tête de fichier.',
  );
  process.exit(2);
}

let graph;
try {
  graph = JSON.parse(raw);
} catch (error) {
  console.error(
    `check-module-cycles : entrée illisible (${error.message}). Attendu : du JSON depcruise.`,
  );
  process.exit(2);
}

// Le graphe est déjà réduit par `--collapse` : chaque nœud est un dossier de module.
const edges = new Map(
  (graph.modules ?? []).map((m) => [
    m.source,
    new Set((m.dependencies ?? []).map((d) => d.resolved)),
  ]),
);

const found = [];
const tolerated = [];

for (const [from, targets] of edges) {
  for (const to of targets) {
    // `a < b` ne retient qu'une fois chaque paire, et jamais l'auto-référence.
    if (from === to || from >= to) continue;
    if (!edges.get(to)?.has(from)) continue;
    (isAllowed(from, to) ? tolerated : found).push([from, to]);
  }
}

for (const [a, b] of tolerated) {
  const { reason } = ALLOWED.find(
    ({ pair }) =>
      (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a),
  );
  console.log(`[tolere]  ${a} <-> ${b}\n  ${reason}`);
}

if (found.length === 0) {
  const suffix = tolerated.length
    ? ` (${tolerated.length} paire(s) tolérée(s), voir ci-dessus)`
    : '';
  console.log(
    `[ok] aucun cycle entre modules (${edges.size} modules examinés)${suffix}`,
  );
  process.exit(0);
}

console.error(`\n[echec] ${found.length} cycle(s) entre modules :\n`);
for (const [a, b] of found) {
  console.error(`  ${a} <-> ${b}`);
}
console.error(
  '\nUn cycle entre modules signifie qu\'aucun des deux ne peut être lu, testé\n' +
    "ni extrait sans l'autre. La cause est presque toujours la même : une\n" +
    'primitive partagée (type, jeu de constantes) rangée dans le module qui l\'a\n' +
    "vue naître. Déplacez-la vers `src/common/`, qui ne dépend d'aucun module —\n" +
    "c'est ce qui a été fait pour `tenant-context.ts` (audit 2026-12-08, D-03).\n" +
    "Si le cycle est un artefact de granularité et non un vrai couplage,\n" +
    'documentez-le dans `ALLOWED`, en tête de ce fichier, avec sa raison.',
);
process.exit(1);
