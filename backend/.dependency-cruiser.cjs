/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Aucune dépendance circulaire entre modules ou fichiers applicatifs.',
      from: {
        pathNot: '^src/generated/',
      },
      to: {
        circular: true,
        pathNot: '^src/generated/',
      },
    },
    {
      name: 'no-infra-to-modules',
      severity: 'error',
      comment:
        'Les couches transverses/infra (common, config, prisma) ne doivent jamais dépendre des modules métier.',
      from: {
        path: '^src/(common|config|prisma)/',
      },
      to: {
        path: '^src/modules/',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: ['node_modules', '^src/generated/'],
    },
    exclude: {
      path: ['^src/generated/', '\\.spec\\.ts$'],
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['main', 'types', 'typings'],
    },
  },
};
