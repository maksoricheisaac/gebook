import { describe, expect, it } from "vitest";

import {
  buildSiteSettingsPayload,
  EMPTY_SITE_SETTINGS,
  isSiteSettingsEmpty,
  toSiteSettingsFormValues,
} from "./site-settings.schema";

describe("toSiteSettingsFormValues", () => {
  it("rend tous les champs vides lorsque rien n'est chargé", () => {
    expect(toSiteSettingsFormValues(undefined)).toEqual(EMPTY_SITE_SETTINGS);
  });

  it("conserve les valeurs reçues", () => {
    const values = toSiteSettingsFormValues({
      ...EMPTY_SITE_SETTINGS,
      phone: "+242 06 000 00 00",
    });

    expect(values.phone).toBe("+242 06 000 00 00");
    expect(values.email).toBe("");
  });
});

describe("buildSiteSettingsPayload", () => {
  it("rogne les espaces de saisie", () => {
    const payload = buildSiteSettingsPayload({
      ...EMPTY_SITE_SETTINGS,
      email: "  contact@exemple.cg  ",
    });

    expect(payload.email).toBe("contact@exemple.cg");
  });

  /*
   * Le point qui distingue cet écran du modèle économique : vider un champ est
   * une action volontaire — retirer un numéro du pied de page — donc la chaîne
   * vide est bien envoyée. L'omettre rendrait l'effacement impossible.
   */
  it("envoie les champs vidés plutôt que de les omettre", () => {
    const payload = buildSiteSettingsPayload({
      ...EMPTY_SITE_SETTINGS,
      phone: "",
    });

    expect(payload).toHaveProperty("phone");
    expect(payload.phone).toBe("");
  });
});

describe("isSiteSettingsEmpty", () => {
  it("est vrai quand rien n'est renseigné", () => {
    expect(isSiteSettingsEmpty(EMPTY_SITE_SETTINGS)).toBe(true);
  });

  it("est vrai quand tout n'est qu'espaces", () => {
    expect(isSiteSettingsEmpty({ ...EMPTY_SITE_SETTINGS, address: "   " })).toBe(true);
  });

  it("est faux dès qu'un champ porte une valeur", () => {
    expect(isSiteSettingsEmpty({ ...EMPTY_SITE_SETTINGS, tiktok: "@gebook" })).toBe(
      false,
    );
  });
});
