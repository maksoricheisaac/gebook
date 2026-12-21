/**
 * Configuration Jest des tests unitaires.
 *
 * POURQUOI UN FICHIER JS, ET NON LA SECTION `jest` DE `package.json`
 * Les cinq alias de chemins (`@/`, `@prisma-client`, `@common/`, `@modules/`)
 * étaient déclarés trois fois — dans `tsconfig.json`, ici, et dans la
 * configuration e2e — avec trois racines relatives différentes. Ajouter un alias
 * demandait trois modifications en trois syntaxes, et oublier la troisième
 * donnait une erreur qui n'apparaissait qu'à l'exécution de la suite e2e, sans
 * que le message n'évoque Jest (audit 2026-12-08, D-06).
 *
 * `pathsToModuleNameMapper` dérive la table depuis `tsconfig.json`, qui devient
 * la seule source de vérité. Mais c'est une fonction : la configuration ne peut
 * donc plus être du JSON. D'où ce fichier, et `jest-e2e.config.cjs` qui l'étend.
 */

const { pathsToModuleNameMapper } = require('ts-jest');

const { compilerOptions } = require('./tsconfig.json');

module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: 'src/.*\.spec\.ts$',
  transform: { '^.+\.(t|j)s$': 'ts-jest' },
  // `prefix` ancre les cibles de `tsconfig.json` (`src/*`, relatives à
  // `baseUrl: "./"`) sur la racine du projet. Les deux configurations partagent
  // donc `rootDir: '.'`, et une seule table d'alias existe.
  moduleNameMapper: pathsToModuleNameMapper(compilerOptions.paths, {
    prefix: '<rootDir>/',
  }),
  setupFiles: ['<rootDir>/test/support/test-env.ts'],
  collectCoverageFrom: ['src/**/*.(t|j)s', '!src/generated/**'],
  coverageDirectory: './coverage',
};
