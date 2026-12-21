// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // Le client Prisma est généré : il n'a pas à être analysé ni corrigé.
    ignores: ['eslint.config.mjs', 'src/generated/**', 'dist/**', 'coverage/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      // `any` désactive le typage : il doit rester une exception justifiée par un
      // commentaire, jamais un raccourci silencieux.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      // Un paramètre préfixé d'un `_` est délibérément inutilisé. Le cas se
      // présente partout où une interface impose une signature plus large que
      // ce dont une implémentation a besoin — `PaymentDriver.parseWebhook`
      // reçoit les en-têtes, que les prestataires sans signature à vérifier
      // ignorent. Sans cette option, chacun de ces paramètres demandait une
      // suppression locale : la convention vaut mieux que sa répétition.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-unsafe-argument': 'error',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
);
