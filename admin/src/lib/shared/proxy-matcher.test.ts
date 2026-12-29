import { describe, expect, it } from "vitest";

import { config } from "@/proxy";

/**
 * Le filtre de `proxy.ts` est une chaîne d'expression régulière : une faute
 * dedans ne se voit ni au typage, ni au build, seulement à l'exécution — et
 * elle s'est déjà vue, le logo GeBook restant cassé sur tout le back-office
 * parce que `logo_gebook.png` n'était pas exclu et recevait une redirection
 * vers la page de connexion.
 */
// Next ancre les filtres sur le chemin entier : sans ancre, une correspondance
// partielle ferait passer `/connexion/code` pour une page protégée.
const matcher = new RegExp("^" + config.matcher[0]! + "$");
const matches = (pathname: string): boolean => matcher.test(pathname);

describe("filtre du proxy du back-office", () => {
  it("protège les pages", () => {
    expect(matches("/")).toBe(true);
    expect(matches("/oeuvres")).toBe(true);
    expect(matches("/oeuvres/abc-123")).toBe(true);
    expect(matches("/parametres")).toBe(true);
  });

  it("laisse passer la connexion et les relais", () => {
    expect(matches("/connexion")).toBe(false);
    expect(matches("/connexion/code")).toBe(false);
    expect(matches("/api/admin/works")).toBe(false);
    expect(matches("/_next/static/chunk.js")).toBe(false);
  });

  /**
   * L'optimiseur d'images de Next récupère le fichier par une requête interne,
   * sans cookie de session : une redirection à cet endroit ne protège rien et
   * casse l'image.
   */
  it("laisse passer les fichiers de public/", () => {
    expect(matches("/logo_gebook.png")).toBe(false);
    expect(matches("/favicon.ico")).toBe(false);
    expect(matches("/robots.txt")).toBe(false);
    expect(matches("/illustration.svg")).toBe(false);
    expect(matches("/photo.jpeg")).toBe(false);
  });

  /** Une page dont le chemin contient un point reste protégée. */
  it("ne confond pas un chemin pointé avec un fichier", () => {
    expect(matches("/auteurs/jean-l.kouka")).toBe(true);
  });
});
