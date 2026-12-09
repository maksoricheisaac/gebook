/**
 * Configuration Jest des tests de bout en bout.
 *
 * Étend la configuration unitaire pour n'en changer que ce qui diffère : les
 * alias, le transformateur et la frontière d'environnement sont partagés, pas
 * recopiés. Remplace l'ancien `test/jest-e2e.json`, qui redéclarait les cinq
 * alias avec une troisième racine relative (audit 2026-12-08, D-06).
 */

const base = require('./jest.config.cjs');

module.exports = {
  ...base,
  testRegex: 'test/.*\.e2e-spec\.ts$',
  // La mise en place d'un test e2e démarre une application Nest complète et
  // applique les migrations : les 5 s par défaut de Jest n'y suffisent pas.
  testTimeout: 30000,
  // Les suites partagent une base de données réelle : les paralléliser les
  // ferait se marcher dessus, et épuisait le pool de connexions.
  maxWorkers: 1,
  workerIdleMemoryLimit: '512MB',
};
