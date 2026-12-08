'use strict';

const fs = require('node:fs');
const path = require('node:path');
const tsConfigPaths = require('tsconfig-paths');

const rootDir = path.resolve(__dirname, '..');
const tsconfig = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'tsconfig.json'), 'utf8'),
);
const rawPaths = tsconfig.compilerOptions?.paths ?? {};
const distPaths = Object.fromEntries(
  Object.entries(rawPaths).map(([alias, targets]) => [
    alias,
    targets.map((target) => target.replace(/^src\//, 'dist/')),
  ]),
);

tsConfigPaths.register({
  baseUrl: rootDir,
  paths: distPaths,
});
