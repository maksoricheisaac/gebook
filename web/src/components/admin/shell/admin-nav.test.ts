import { describe, expect, it } from "vitest";

import { adminBreadcrumb } from "@/src/components/admin/shell/admin-nav";

/**
 * `useAdminNav()` dépend du contexte tenant et se teste avec un rendu ;
 * `adminBreadcrumb()` est une fonction pure, et c'est elle qui porte le risque
 * de régression : elle dérive ses intitulés de `ADMIN_NAV`, donc tout
 * renommage ou regroupement passe par ici.
 */
describe("adminBreadcrumb", () => {
  it("réduit le tableau de bord à une seule étape", () => {
    expect(adminBreadcrumb("/admin")).toEqual([{ label: "Tableau de bord" }]);
  });

  it("intercale le groupe de la section", () => {
    expect(adminBreadcrumb("/admin/commandes")).toEqual([
      { label: "Administration", href: "/admin" },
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
    expect(adminBreadcrumb("/admin/oeuvres/abc-123")).toEqual([
      { label: "Administration", href: "/admin" },
      { label: "Catalogue" },
      { label: "Œuvres", href: "/admin/oeuvres" },
    ]);
  });

  /** Les entrées du pied de barre n'ont pas de groupe : deux étapes, pas trois. */
  it("gère une entrée sans groupe", () => {
    expect(adminBreadcrumb("/admin/parametres")).toEqual([
      { label: "Administration", href: "/admin" },
      { label: "Paramètres", href: undefined },
    ]);
  });

  /**
   * `/admin` préfixe toutes les autres routes : sans tri par spécificité, il
   * remporterait la correspondance et tout le back-office s'appellerait
   * « Tableau de bord ».
   */
  it("ne confond pas une sous-section avec le tableau de bord", () => {
    const trail = adminBreadcrumb("/admin/modele-economique");

    expect(trail.at(-1)).toEqual({
      label: "Modèle économique",
      href: undefined,
    });
  });

  it("retombe sur « Administration » pour une route inconnue", () => {
    expect(adminBreadcrumb("/admin/section-inexistante")).toEqual([
      { label: "Administration", href: "/admin" },
    ]);
  });
});
