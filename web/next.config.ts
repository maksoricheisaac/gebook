import type { NextConfig } from "next";
import path from "node:path";

/*
 * Les couvertures et photos téléversées sont servies par l'API, mais elles
 * transitent par le relais `app/api/media/[...path]` : côté navigateur ce sont
 * donc des images de première partie, aux URL relatives.
 *
 * `remotePatterns` n'a plus lieu d'être — il autorisait `next/image` à charger
 * directement depuis l'origine de l'API, ce que la politique
 * `Cross-Origin-Resource-Policy` de celle-ci empêchait de toute façon.
 */
const nextConfig: NextConfig = {
  output: "standalone",
  // Racine de traçage du build autonome. Par défaut, `output: "standalone"`
  // ne trace que le dossier du projet. Depuis l'extraction de
  // `@gebook/shared`, une partie du code exécuté vit au-dessus — dans
  // `packages/shared` et dans le `node_modules` de la racine pnpm, que les
  // liens symboliques du workspace font pointer hors de ce dossier. Sans cette
  // ligne, le build réussit et l'image démarre, puis échoue à la première page
  // qui touche au code partagé : `MODULE_NOT_FOUND`, à l'exécution seulement.
  outputFileTracingRoot: path.join(import.meta.dirname, ".."),
  images: {
    // Les couvertures ont un rapport 2/3 : inutile de générer les très grandes
    // largeurs prévues par défaut pour des visuels pleine page.
    imageSizes: [96, 128, 176, 220, 256, 320, 384],
  },
  /*
   * `/espaces` est devenu `/publishers` (décision produit du 28 décembre 2026 :
   * le produit adopte le vocabulaire des maquettes validées).
   *
   * Redirection permanente plutôt que simple suppression : ces adresses ont été
   * publiées — la vitrine d'un éditeur est partageable depuis le back-office,
   * et le bouton de partage du site produisait des liens `/espaces/<slug>`. Les
   * casser enverrait sur une 404 des liens déjà envoyés par courriel ou par
   * WhatsApp, et ferait perdre le référencement acquis.
   */
  async redirects() {
    return [
      { source: "/espaces", destination: "/publishers", permanent: true },
      { source: "/espaces/:slug", destination: "/publishers/:slug", permanent: true },
    ];
  },
};

export default nextConfig;
