import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * Socle de test du frontend.
 *
 * Vitest plutôt que Jest : le projet n'a aucune chaîne Babel, et Vitest lit
 * directement le TypeScript et le JSX via esbuild — aucun transformeur à
 * configurer, aucun risque de divergence avec ce que `next build` compile.
 *
 * `environment: "jsdom"` est posé globalement, bien que les premiers tests ne
 * couvrent que des fonctions pures : c'est ce qui permet d'ajouter un test de
 * composant sans retoucher cette configuration.
 *
 * Les tests vivent à côté du code testé (`src/lib/.../*.test.ts`), comme les
 * `*.spec.ts` du backend vivent à côté de leurs services. Les suites e2e de
 * l'API restent la référence pour tout ce qui traverse le réseau : ce qui est
 * testé ici est ce qui n'en a pas besoin.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["{app,src}/**/*.test.{ts,tsx}"],
    // `.next/` contient des copies compilées des sources : sans cette exclusion,
    // Vitest y découvrirait les mêmes tests une seconde fois.
    exclude: ["node_modules/**", ".next/**"],
  },
});
