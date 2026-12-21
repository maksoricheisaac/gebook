import { describe, expect, it } from "vitest";

import {
  EMPTY_TEAM_INVITE,
  TEAM_ROLE_LABELS,
  TEAM_ROLES,
  teamInviteSchema,
} from "./team.schema";

describe("team.schema", () => {
  it("accepte une invitation complète et normalise l'adresse", () => {
    const result = teamInviteSchema.safeParse({
      email: "  nouvelle.recrue@example.test  ",
      role: "editor",
    });

    expect(result.success).toBe(true);
    // `trim` s'applique avant la validation : une adresse collée depuis un
    // courriel, espaces compris, ne doit pas être refusée.
    expect(result.data?.email).toBe("nouvelle.recrue@example.test");
  });

  it("refuse une adresse vide ou mal formée", () => {
    expect(teamInviteSchema.safeParse({ email: "", role: "viewer" }).success).toBe(false);
    expect(teamInviteSchema.safeParse({ email: "   ", role: "viewer" }).success).toBe(
      false,
    );
    expect(
      teamInviteSchema.safeParse({ email: "pas-une-adresse", role: "viewer" }).success,
    ).toBe(false);
  });

  it("refuse un rôle inconnu", () => {
    expect(
      teamInviteSchema.safeParse({
        email: "a@example.test",
        role: "superadmin",
      }).success,
    ).toBe(false);
  });

  it("accepte chacun des rôles déclarés", () => {
    for (const role of TEAM_ROLES) {
      expect(teamInviteSchema.safeParse({ email: "a@example.test", role }).success).toBe(
        true,
      );
    }
  });

  /**
   * Un rôle sans libellé s'afficherait dans le tableau comme une clé technique
   * (« marketing ») au lieu de son nom français. Le défaut passerait inaperçu
   * en relecture : seule une correspondance exhaustive le signale.
   */
  it("donne un libellé à chaque rôle", () => {
    for (const role of TEAM_ROLES) {
      expect(TEAM_ROLE_LABELS[role]).toBeTruthy();
    }
  });

  it("propose le rôle le moins puissant par défaut", () => {
    // Un formulaire d'invitation pré-réglé sur « Administrateur » ferait
    // attribuer des droits par inadvertance, d'un simple oubli de relecture.
    expect(EMPTY_TEAM_INVITE.role).toBe("viewer");
    expect(teamInviteSchema.safeParse({ ...EMPTY_TEAM_INVITE }).success).toBe(false);
  });
});
