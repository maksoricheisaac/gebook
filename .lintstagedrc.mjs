import path from "node:path";

/**
 * Nombre de fichiers passes a une meme invocation d'outil.
 *
 * `cmd.exe` refuse toute ligne de commande depassant environ 8 191 caracteres.
 * Sans decoupage, lint-staged concatene tous les chemins indexes en une seule
 * commande : la refonte de decembre 2026 comptait 169 fichiers backend, soit
 * 7 453 caracteres de chemins avant meme le prefixe `pnpm --dir … exec … `, et
 * le hook echouait sur « La ligne de commande est trop longue » sans avoir
 * verifie quoi que ce soit. Le commit etait alors impossible autrement qu'en
 * desactivant le filet — exactement ce qu'un hook doit eviter.
 *
 * 40 laisse une marge large (environ 2 Ko de chemins) tout en gardant peu
 * d'invocations : un lot ordinaire de quelques fichiers tient dans un paquet.
 */
const CHUNK_SIZE = 40;

const chunk = (items, size) => {
  const groups = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
};

const toRelative = (dir) => (files) =>
  files.map((file) => `"${path.relative(path.resolve(dir), file)}"`);

/**
 * Construit une commande par outil et par paquet de fichiers.
 *
 * L'ordre reste celui d'avant pour chaque paquet — `eslint --fix` puis
 * `prettier --write` — parce que le formatage doit avoir le dernier mot sur ce
 * que les regles auto-corrigibles d'ESLint ont reecrit.
 */
const perChunk = (dir, tools) => (files) =>
  chunk(files, CHUNK_SIZE).flatMap((group) => {
    const args = toRelative(dir)(group).join(" ");
    return tools.map((tool) => `pnpm --dir ${dir} exec ${tool} ${args}`);
  });

export default {
  "web/**/*.{ts,tsx}": perChunk("web", [
    "eslint --fix",
    "prettier --write",
  ]),
  "web/**/*.css": perChunk("web", ["prettier --write"]),
  "admin/**/*.{ts,tsx}": perChunk("admin", [
    "eslint --fix",
    "prettier --write",
  ]),
  "admin/**/*.css": perChunk("admin", ["prettier --write"]),
  "api/**/*.ts": perChunk("api", ["eslint --fix", "prettier --write"]),
  // Code partagé par le site public et le back-office : vérifié dans son
  // propre paquet, avec sa propre configuration ESLint — celle des deux
  // applications s'appuie sur `eslint-config-next`, que ce paquet n'a pas.
  "packages/shared/**/*.{ts,tsx}": perChunk("packages/shared", [
    "eslint --fix",
    "prettier --write",
  ]),
  "packages/shared/**/*.css": perChunk("packages/shared", ["prettier --write"]),
};
