#!/usr/bin/env node
/**
 * Garde-fou anti-dérive entre le site public et le back-office.
 *
 * Le back-office est une application Next.js indépendante : elle ne partage ni
 * bundle ni `node_modules` avec `web/`. Les règles métier communes
 * (transitions de commande, statuts d'œuvre, libellés, types d'API) y sont donc
 * physiquement dupliquées, ce que le brief de migration interdit explicitement
 * (« Ne duplique pas la logique métier entre les frontends »).
 *
 * Ce script est le compromis assumé, et il doit le rester : il compare octet
 * pour octet les fichiers listés ci-dessous entre `web/` et `admin/`, et
 * échoue si l'un diverge. La duplication n'est donc jamais silencieuse — toute
 * modification doit être portée des deux côtés, sous peine de rompre la CI.
 *
 * Ce n'est pas une solution, c'est un filet. La vraie correction est d'extraire
 * ces fichiers dans un paquet d'espace de travail partagé (`packages/shared`),
 * consommé par les deux applications ; elle suppose de faire passer `web/`
 * et `admin/` sous une racine pnpm commune et d'adapter les contextes de build
 * Docker. Voir `docs/ADMIN_SEPARATION.md`.
 *
 * Volontairement hors liste : `session-cookie.ts`, qui **doit** différer — c'est
 * lui qui cloisonne la session d'administration de celle du site public.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const adminRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webRoot = resolve(adminRoot, "..", "web");

/** Fichiers qui doivent rester rigoureusement identiques de part et d'autre. */
const SHARED_FILES = [
  "src/lib/shared/activity-log.ts",
  "src/lib/shared/api-types.ts",
  "src/lib/shared/auth-shared.ts",
  "src/lib/shared/catalog-shared.ts",
  "src/lib/shared/order-status-labels.ts",
  "src/lib/shared/order-transitions.ts",
  "src/lib/shared/payment-shared.ts",
  "src/lib/shared/tenant-shared.ts",
  "src/lib/shared/tenant-type.ts",
  "src/lib/shared/work-status.ts",
  "src/lib/utils/assets.ts",
  "src/lib/utils/format.ts",
  "src/lib/utils/rich-text.ts",
  "src/lib/utils/slugify.ts",
  "src/lib/utils/translation-form.ts",
  "src/lib/utils/utils.ts",
];

const digest = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

const divergent = [];
const missing = [];

for (const relative of SHARED_FILES) {
  const adminPath = join(adminRoot, relative);
  const webPath = join(webRoot, relative);

  let adminHash;
  let webHash;
  try {
    adminHash = digest(adminPath);
  } catch {
    missing.push(`admin/${relative}`);
    continue;
  }
  try {
    webHash = digest(webPath);
  } catch {
    missing.push(`web/${relative}`);
    continue;
  }

  if (adminHash !== webHash) {
    divergent.push(relative);
  }
}

if (missing.length === 0 && divergent.length === 0) {
  console.log(`Parité du code partagé : ${SHARED_FILES.length} fichiers identiques.`);
  process.exit(0);
}

if (missing.length > 0) {
  console.error("Fichiers partagés introuvables :");
  for (const path of missing) console.error(`  - ${path}`);
}

if (divergent.length > 0) {
  console.error("\nCes fichiers ont divergé entre web/ et admin/ :");
  for (const path of divergent) console.error(`  - ${path}`);
  console.error(
    "\nPortez la modification des deux côtés, ou retirez le fichier de\n" +
      "SHARED_FILES dans admin/scripts/check-shared-parity.mjs en justifiant\n" +
      "pourquoi il doit désormais différer.",
  );
}

process.exit(1);
