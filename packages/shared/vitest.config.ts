import { defineConfig } from "vitest/config";

/**
 * Les tests du code partagé tournent ici, une seule fois, et non dans chaque
 * application : c'est tout l'intérêt de l'extraction. `web/` et `admin/`
 * exécutaient jusqu'ici les mêmes six fichiers de test sur deux copies
 * identiques des mêmes sources.
 *
 * Environnement `node` : ce paquet ne contient aucun composant React ni aucun
 * accès au DOM — seulement des fonctions pures et des types.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
