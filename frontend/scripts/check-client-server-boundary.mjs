/**
 * Interdit à un composant client d'atteindre `src/lib/server/`, même indirectement.
 *
 * POURQUOI UN SCRIPT ET NON UNE RÈGLE `dependency-cruiser`
 * La règle dépend des directives `"use client"` / `"use server"` — donc du
 * *contenu* d'un fichier, pas de son chemin. `dependency-cruiser` raisonne sur
 * les chemins et ne lit pas les directives ; ESLint, lui, voit un fichier à la
 * fois et ignore la chaîne d'imports. Aucun des deux ne peut exprimer ce
 * contrôle. Celui-ci réutilise le graphe que `dependency-cruiser` produit déjà,
 * et n'y ajoute que la lecture des directives et un parcours transitif.
 *
 * `server-only` (le mécanisme officiel de Next) a été envisagé puis écarté :
 * `src/lib/server/api.ts` est importé par 10 des 12 fichiers du dossier, dont
 * `bff-proxy.ts` que `bff-proxy.test.ts` teste sous Vitest. Or `server-only`
 * lève à l'import hors contexte React Server Component : il aurait cassé la
 * suite de tests, et l'en exempter aurait demandé un alias dans
 * `vitest.config.mts` — de la configuration pour contourner un garde-fou.
 *
 * POURQUOI CE CONTRÔLE COMPTE
 * `src/lib/server/` lit le cookie de session httpOnly et parle à l'API avec les
 * droits de l'utilisateur. L'importer depuis un composant client, c'est au mieux
 * un build cassé, au pire du code de lecture de session embarqué dans le bundle
 * navigateur. C'est la règle la plus dangereuse du dossier, et elle n'était
 * écrite que dans `src/lib/README.md` (audit 2026-12-08, D-04).
 *
 * DEUX COUPURES, SANS LESQUELLES LE CONTRÔLE NE DIT RIEN DE VRAI
 * Les deux ont été trouvées en l'exécutant, pas en le raisonnant : la première
 * version signalait 21 violations, toutes fausses.
 *
 *   1. `"use server"` arrête le parcours. Un composant client qui importe une
 *      Server Action est le motif Next normal : le bundler remplace l'import
 *      par un stub RPC, et le code serveur ne part jamais au navigateur. Les 21
 *      « violations » passaient toutes par `src/lib/actions/`.
 *   2. Les arêtes purement `type-only` sont ignorées : TypeScript les efface,
 *      rien n'atteint le bundle. Importer un *type* depuis `server/` est sans
 *      danger.
 *
 * Usage, depuis `pnpm run lint:arch` :
 *   depcruise src app --config .dependency-cruiser.cjs --output-type json \
 *     | node scripts/check-client-server-boundary.mjs
 */

import fs from 'node:fs';

const FORBIDDEN = /^src\/lib\/server\//;

/** Directive de frontière en tête de fichier, commentaires éventuels ignorés. */
const DIRECTIVE =
  /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*["']use (client|server)["']/;

const directiveOf = (source) => {
  let head;
  try {
    head = fs.readFileSync(source, 'utf8').slice(0, 400);
  } catch {
    return null;
  }
  const match = DIRECTIVE.exec(head);
  return match === null ? null : match[1];
};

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
    "check-client-server-boundary : rien reçu sur l'entrée standard. Ce script " +
      'attend la sortie JSON de depcruise ; voir le commentaire en tête de fichier.',
  );
  process.exit(2);
}

let graph;
try {
  graph = JSON.parse(raw);
} catch (error) {
  console.error(
    `check-client-server-boundary : entrée illisible (${error.message}).`,
  );
  process.exit(2);
}

const edges = new Map();
for (const module of graph.modules ?? []) {
  edges.set(
    module.source,
    (module.dependencies ?? [])
      .filter((d) => !(d.dependencyTypes ?? []).includes('type-only'))
      .map((d) => d.resolved),
  );
}

const directives = new Map(
  [...edges.keys()].map((source) => [source, directiveOf(source)]),
);

const clients = [...directives].filter(([, d]) => d === 'client').map(([s]) => s);
const serverBoundaries = new Set(
  [...directives].filter(([, d]) => d === 'server').map(([s]) => s),
);

/** Plus court chemin du composant client vers un fichier interdit, s'il existe. */
const pathToForbidden = (start) => {
  const queue = [[start]];
  const seen = new Set([start]);
  while (queue.length > 0) {
    const trail = queue.shift();
    for (const next of edges.get(trail.at(-1)) ?? []) {
      if (seen.has(next)) continue;
      if (FORBIDDEN.test(next)) return [...trail, next];
      seen.add(next);
      // `"use server"` est une frontière réelle : ne pas traverser.
      if (!serverBoundaries.has(next)) queue.push([...trail, next]);
    }
  }
  return null;
};

const violations = clients
  .map((client) => pathToForbidden(client))
  .filter((trail) => trail !== null);

if (violations.length === 0) {
  console.log(
    `[ok] frontière client/serveur tenue (${clients.length} composants clients, ` +
      `${serverBoundaries.size} frontières "use server", aucun accès à src/lib/server/)`,
  );
  process.exit(0);
}

console.error(
  `\n[echec] ${violations.length} composant(s) client atteignent src/lib/server/ :\n`,
);
for (const trail of violations) {
  console.error('  ' + trail.join('\n    -> ') + '\n');
}
console.error(
  "`src/lib/server/` lit le cookie de session httpOnly et parle à l'API avec les\n" +
    "droits de l'utilisateur : rien de tout cela n'a sa place dans un bundle\n" +
    'navigateur. Trois issues, selon le besoin réel :\n' +
    '  - la donnée est déjà connue du serveur : la passer en props depuis un\n' +
    '    composant serveur, au lieu de la refaire chercher par le client ;\n' +
    '  - une mutation : une Server Action dans `src/lib/actions/` — le parcours\n' +
    "    s'y arrête, c'est une frontière légitime ;\n" +
    "  - le client doit vraiment appeler l'API : passer par `src/lib/api/`, qui\n" +
    "    traverse le relais BFF (`app/api/*/[...path]/route.ts`) — c'est ce\n" +
    '    relais qui porte le cookie, côté serveur.',
);
process.exit(1);
