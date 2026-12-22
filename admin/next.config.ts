import type { NextConfig } from "next";
import path from "node:path";

/*
 * Back-office GeBook — application Next.js indépendante servie sur
 * `admin.gebook.org`.
 *
 * Elle ne partage ni layout, ni navigation, ni bundle avec le site public : un
 * défaut de l'un ne peut pas atteindre l'autre. Les couvertures et fichiers
 * téléversés transitent par le relais `app/api/admin/[...path]`, côté serveur,
 * donc aucune origine distante n'est à autoriser pour `next/image`.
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
    // Mêmes largeurs que le site public : les couvertures ont un rapport 2/3 et
    // le back-office n'en affiche jamais de pleine page.
    imageSizes: [96, 128, 176, 220, 256, 320, 384],
  },
  // Le back-office ne doit jamais être indexé, quelle que soit la page : la
  // consigne est posée ici en en-tête HTTP en plus des `metadata.robots` de
  // chaque layout, car un en-tête couvre aussi les réponses non HTML.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
