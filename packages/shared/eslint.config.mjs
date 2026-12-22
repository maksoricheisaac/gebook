import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

/**
 * Ce paquet ne contient ni composant React ni route Next.js : la configuration
 * `eslint-config-next` des deux applications n'aurait rien à y vérifier, et
 * imposerait une dépendance à Next.js à du code qui n'en a pas.
 *
 * `recommendedTypeChecked` plutôt que `recommended` : du code partagé par deux
 * applications est précisément celui où une promesse oubliée ou un `any`
 * implicite coûte le plus cher, parce que l'erreur est dupliquée des deux
 * côtés.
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
    files: ["src/**/*.ts"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["*.mjs", "*.cjs", "*.ts"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { parserOptions: { projectService: false, project: null } },
  },
]);
