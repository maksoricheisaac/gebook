import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/**
 * Ce paquet n'héberge aucune route Next.js : la configuration
 * `eslint-config-next` des deux applications y vérifierait surtout des règles
 * sans objet (`next/no-img-element`, `next/no-html-link-for-pages`…) et
 * imposerait une dépendance à Next.js à du code qui n'en a pas.
 *
 * Il héberge en revanche, depuis l'extraction des primitives d'interface, des
 * composants React (`src/ui/`, `src/hooks/`). Les règles qui comptent pour eux
 * sont donc reprises plugin par plugin :
 *
 *   - `react-hooks` : c'est `react-hooks/set-state-in-effect` qui a dicté
 *     l'écriture de `use-mobile.ts` en `useSyncExternalStore`. Sans ce plugin
 *     ici, la règle qui a façonné le fichier ne le surveillerait plus.
 *   - `jsx-a11y` : les primitives sont le seul endroit où une faute
 *     d'accessibilité se duplique sur les trois expériences d'un coup.
 *
 * `recommendedTypeChecked` plutôt que `recommended` : du code partagé par deux
 * applications est précisément celui où une promesse oubliée ou un `any`
 * implicite coûte le plus cher, parce que l'erreur est dupliquée des deux côtés.
 *
 * Les règles typées sont restreintes à `src/` — et explicitement désactivées
 * ailleurs. Les fichiers de configuration de ce dossier ne figurent pas dans
 * `tsconfig.json` (ils ne font pas partie du code livré), et le service de
 * projet de TypeScript refuse tout fichier qu'il n'y trouve pas : les laisser
 * dans le périmètre typé faisait échouer le lint sur la configuration
 * elle-même, sans rien dire du code.
 */
export default defineConfig([
  globalIgnores(["node_modules/**", "coverage/**"]),
  js.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["src/**/*.tsx"],
    /* `configs.flat[…]` et `flatConfigs[…]` : les deux plugins exposent encore
       leurs préréglages historiques au format `.eslintrc` (`plugins` en
       tableau de chaînes), que la config plate rejette. Ce sont ces deux
       entrées-ci qui sont au bon format. */
    extends: [
      reactHooks.configs.flat["recommended-latest"],
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    /*
     * `chart.tsx` est le bloc shadcn/ui d'encapsulation de Recharts, repris tel
     * quel. Les règles typées s'y heurtent au typage de Recharts lui-même : les
     * charges utiles de `<Tooltip>` et de `<Legend>` y sont déclarées `any`, et
     * le `dataKey` d'une série est typé `string | number | ((obj: any) => any)`.
     * Aucune des onze remontées ne désigne une faute de ce dépôt — elles
     * décrivent la bibliothèque.
     *
     * Le périmètre est volontairement réduit à ce seul fichier : les règles
     * restent actives partout ailleurs, y compris sur les graphiques métier qui
     * s'appuient dessus. Elles sautent le jour où Recharts resserre ses types.
     */
    files: ["src/ui/chart.tsx"],
    rules: {
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unnecessary-type-assertion": "off",
      "@typescript-eslint/restrict-template-expressions": "off",
    },
  },
  {
    files: ["*.mjs", "*.cjs", "*.ts"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { parserOptions: { projectService: false, project: null } },
  },
]);
