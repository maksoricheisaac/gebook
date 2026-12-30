import { describe, expect, it } from "vitest";

import { adminBreadcrumb, adminSpaceKind } from "@/src/components/admin/shell/admin-nav";

/**
 * `useAdminNav()` dépend du contexte tenant et se teste avec un rendu ;
 * `adminBreadcrumb()` est une fonction pure, et c'est elle qui porte le risque
 * de régression : elle dérive ses intitulés de `ADMIN_NAV`, donc tout
 * renommage ou regroupement passe par ici.
 */
describe("adminBreadcrumb", () => {
  it("réduit le tableau de bord à une seule étape", () => {
    expect(adminBreadcrumb("/")).toEqual([{ label: "Tableau de bord" }]);
  });

  it("intercale le groupe de la section", () => {
    expect(adminBreadcrumb("/commandes")).toEqual([
      { label: "Administration", href: "/" },
      { label: "Ventes" },
      { label: "Commandes", href: undefined },
    ]);
  });

  /**
   * Une page de détail hérite du fil de sa section, avec un lien de retour
   * vers celle-ci : seule la section est connue de la liste de navigation, le
   * titre de l'élément appartient à la page.
   */
  it("rend la section cliquable depuis une page de détail", () => {
    expect(adminBreadcrumb("/oeuvres/abc-123")).toEqual([
      { label: "Administration", href: "/" },
      { label: "Catalogue" },
      { label: "Œuvres", href: "/oeuvres" },
    ]);
  });

  /** Les entrées du pied de barre n'ont pas de groupe : deux étapes, pas trois. */
  it("gère une entrée sans groupe", () => {
    expect(adminBreadcrumb("/parametres")).toEqual([
      { label: "Administration", href: "/" },
      { label: "Paramètres", href: undefined },
    ]);
  });

  /**
   * `/admin` préfixe toutes les autres routes : sans tri par spécificité, il
   * remporterait la correspondance et tout le back-office s'appellerait
   * « Tableau de bord ».
   */
  it("ne confond pas une sous-section avec le tableau de bord", () => {
    const trail = adminBreadcrumb("/modele-economique");

    expect(trail.at(-1)).toEqual({
      label: "Modèle économique",
      href: undefined,
    });
  });

  it("retombe sur « Administration » pour une route inconnue", () => {
    expect(adminBreadcrumb("/section-inexistante")).toEqual([
      { label: "Administration", href: "/" },
    ]);
  });
});

/**
 * Le back-office abrite trois espaces. Se tromper d'espace ne casse rien de
 * visible tout de suite : la barre latérale montre simplement les entrées de
 * quelqu'un d'autre, ce qui est exactement le genre de défaut qu'on ne
 * remarque qu'une fois en ligne.
 */
describe("adminSpaceKind", () => {
  it("donne la priorité à l'administration de la plateforme", () => {
    expect(adminSpaceKind(true, null)).toBe("platform");
    // Un administrateur plateforme qui a aussi un espace reste du côté
    // plateforme : c'est son rôle le plus large.
    expect(adminSpaceKind(true, "author")).toBe("platform");
  });

  it("distingue l'auteur de l'éditeur par son rôle dans l'espace", () => {
    expect(adminSpaceKind(false, "author")).toBe("author");
    expect(adminSpaceKind(false, "owner")).toBe("publisher");
    expect(adminSpaceKind(false, "editor")).toBe("publisher");
    expect(adminSpaceKind(false, "viewer")).toBe("publisher");
  });

  /**
   * Sans espace actif ni droit plateforme, `TenantAccessGuard` refuse déjà
   * tout côté API. La navigation ne doit pas pour autant se retrouver sans
   * forme : elle retombe sur l'éditeur, le plus restreint des deux.
   */
  it("retombe sur l'éditeur sans rôle connu", () => {
    expect(adminSpaceKind(false, null)).toBe("publisher");
  });
});

describe("adminBreadcrumb — par espace", () => {
  it("part de l'espace où l'on se trouve", () => {
    expect(adminBreadcrumb("/oeuvres", "publisher")).toEqual([
      { label: "Éditeur", href: "/" },
      { label: "Catalogue" },
      { label: "Œuvres", href: undefined },
    ]);
  });

  /** L'auteur voit « Mes œuvres » : la route est la même, pas l'intitulé. */
  it("reprend l'intitulé de l'espace auteur", () => {
    expect(adminBreadcrumb("/oeuvres", "author")).toEqual([
      { label: "Auteur", href: "/" },
      { label: "Publication" },
      { label: "Mes œuvres", href: undefined },
    ]);
  });

  /**
   * Une entrée qu'un espace ne montre pas garde son intitulé mais perd son
   * groupe : le fil reste juste plutôt que d'inventer une section.
   */
  it("n'invente pas de section pour une route d'un autre espace", () => {
    expect(adminBreadcrumb("/commandes", "author")).toEqual([
      { label: "Auteur", href: "/" },
      { label: "Commandes", href: undefined },
    ]);
  });

  it("nomme la racine de chaque espace", () => {
    expect(adminBreadcrumb("/", "publisher")).toEqual([{ label: "Vue d’ensemble" }]);
    expect(adminBreadcrumb("/inconnue", "publisher")).toEqual([
      { label: "Éditeur", href: "/" },
    ]);
  });
});

describe("adminBreadcrumb — Activité de l'éditeur", () => {
  it("situe « Performances » dans Activité", () => {
    expect(adminBreadcrumb("/performances", "publisher")).toEqual([
      { label: "Éditeur", href: "/" },
      { label: "Activité" },
      { label: "Performances" },
    ]);
  });

  it("situe « Finances » dans Activité", () => {
    expect(adminBreadcrumb("/finances", "publisher")).toEqual([
      { label: "Éditeur", href: "/" },
      { label: "Activité" },
      { label: "Finances" },
    ]);
  });
});

describe("adminBreadcrumb — Activité de l'auteur", () => {
  it("situe « Ventes et revenus » dans Activité", () => {
    expect(adminBreadcrumb("/ventes", "author")).toEqual([
      { label: "Auteur", href: "/" },
      { label: "Activité" },
      { label: "Ventes et revenus" },
    ]);
  });

  it("nomme la racine de l'espace auteur", () => {
    expect(adminBreadcrumb("/", "author")).toEqual([{ label: "Vue d’ensemble" }]);
  });
});

describe("adminSpaceKind — auteur indépendant", () => {
  it("sert l'espace auteur au propriétaire d'un espace d'auteur indépendant", () => {
    expect(adminSpaceKind(false, "owner", "independent_author")).toBe("author");
  });

  it("sert l'espace éditeur au propriétaire d'une maison d'édition", () => {
    expect(adminSpaceKind(false, "owner", "publishing_house")).toBe("publisher");
  });

  it("garde l'espace auteur pour un membre de rôle auteur, quel que soit le type", () => {
    expect(adminSpaceKind(false, "author", "publishing_house")).toBe("author");
  });
});
