import { describe, expect, it } from "vitest";

import {
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyLoginOtpSchema,
  verifyRecoveryCodeSchema,
  verifyTotpSchema,
} from "@/src/lib/actions/auth.schema";
import { parseFormData } from "@/src/lib/actions/form-validation";
import { createSuperadminSchema } from "@/src/lib/actions/setup.schema";

/** Construit le `FormData` que le navigateur enverrait. */
function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    data.set(key, value);
  }
  return data;
}

const VALID_REGISTRATION = {
  firstName: "  Awa  ",
  lastName: "Sossou",
  email: "  Awa.Sossou@Example.TEST ",
  password: "Motdepasse1",
  passwordConfirmation: "Motdepasse1",
  acceptTerms: "on",
};

describe("registerSchema", () => {
  it("normalise l’adresse et les noms", () => {
    const result = parseFormData(registerSchema, formData(VALID_REGISTRATION));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.email).toBe("awa.sossou@example.test");
    expect(result.data.firstName).toBe("Awa");
    expect(result.data.acceptTerms).toBe(true);
  });

  /**
   * Un nom de famille vide n'est pas la même chose qu'un nom absent : l'API
   * accepte le second et refuserait le premier.
   */
  it("ramène un nom de famille vide à une absence", () => {
    const result = parseFormData(
      registerSchema,
      formData({ ...VALID_REGISTRATION, lastName: "   " }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.lastName).toBeUndefined();
  });

  it("refuse deux mots de passe différents, sur le champ de confirmation", () => {
    const result = parseFormData(
      registerSchema,
      formData({ ...VALID_REGISTRATION, passwordConfirmation: "Motdepasse2" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.passwordConfirmation).toMatch(/identiques/);
  });

  it("refuse une inscription sans acceptation des conditions", () => {
    const data = formData(VALID_REGISTRATION);
    data.delete("acceptTerms");

    const result = parseFormData(registerSchema, data);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.acceptTerms).toMatch(/conditions/);
  });

  /**
   * La politique de mot de passe appartient à l'API : la recopier ici
   * donnerait deux vérités, dont la plus stricte refuserait ce que l'autre
   * accepte. Ce test fige ce choix, pour qu'il ne se perde pas.
   */
  it("laisse l’API juger de la force du mot de passe", () => {
    const result = parseFormData(
      registerSchema,
      formData({
        ...VALID_REGISTRATION,
        password: "court",
        passwordConfirmation: "court",
      }),
    );

    expect(result.ok).toBe(true);
  });

  it("refuse un mot de passe vide", () => {
    const result = parseFormData(
      registerSchema,
      formData({
        ...VALID_REGISTRATION,
        password: "",
        passwordConfirmation: "",
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.password).toMatch(/obligatoire/);
  });
});

describe("loginSchema", () => {
  it("accepte une connexion complète", () => {
    const result = parseFormData(
      loginSchema,
      formData({ email: "awa@example.test", password: "x" }),
    );

    expect(result.ok).toBe(true);
  });

  it("refuse une adresse e-mail invalide", () => {
    const result = parseFormData(loginSchema, formData({ email: "awa@", password: "x" }));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.email).toMatch(/adresse e-mail valide/);
  });

  /**
   * Le champ `retour` n'appartient pas au schéma : il ne part jamais vers
   * l'API et reste filtré par `safeRedirectPath()`, seul à savoir ce qu'est une
   * destination acceptable.
   */
  it("ignore les champs étrangers au schéma", () => {
    const result = parseFormData(
      loginSchema,
      formData({
        email: "awa@example.test",
        password: "x",
        redirectTo: "https://ailleurs.test",
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).not.toHaveProperty("redirect");
  });
});

describe("verifyEmailSchema", () => {
  it("refuse un jeton vide", () => {
    const result = parseFormData(verifyEmailSchema, formData({ token: " " }));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.token).toMatch(/invalide ou a expiré/);
  });
});

describe("verifyLoginOtpSchema", () => {
  it("accepte un code saisi avec des espaces", () => {
    const result = parseFormData(
      verifyLoginOtpSchema,
      formData({ email: "awa@example.test", code: "123 456" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.code).toBe("123456");
  });

  it("refuse un code trop court", () => {
    const result = parseFormData(
      verifyLoginOtpSchema,
      formData({ email: "awa@example.test", code: "12345" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.code).toMatch(/6 chiffres/);
  });
});

describe("verifyTotpSchema", () => {
  it("refuse un code non numérique", () => {
    const result = parseFormData(verifyTotpSchema, formData({ code: "abcdef" }));

    expect(result.ok).toBe(false);
  });
});

describe("verifyRecoveryCodeSchema", () => {
  it("normalise un code saisi avec un tiret et en minuscules", () => {
    const result = parseFormData(
      verifyRecoveryCodeSchema,
      formData({ code: "abcde-fghjk" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.code).toBe("ABCDEFGHJK");
  });

  /** L'alphabet exclut I, L, O, 0 et 1, qu'on confond à la lecture. */
  it("refuse un caractère ambigu", () => {
    const result = parseFormData(
      verifyRecoveryCodeSchema,
      formData({ code: "ABCDEFGHI0" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.code).toMatch(/10 caractères/);
  });
});

describe("createSuperadminSchema", () => {
  it("refuse une création sans jeton d’installation", () => {
    const result = parseFormData(
      createSuperadminSchema,
      formData({ ...VALID_REGISTRATION, token: "" }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.token).toMatch(/jeton de configuration/);
  });

  it("accepte une création complète", () => {
    const result = parseFormData(
      createSuperadminSchema,
      formData({ ...VALID_REGISTRATION, token: "jeton-de-test" }),
    );

    expect(result.ok).toBe(true);
  });
});

describe("requestPasswordResetSchema", () => {
  it("normalise l’adresse", () => {
    const result = parseFormData(
      requestPasswordResetSchema,
      formData({ email: " Awa@Example.TEST " }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.email).toBe("awa@example.test");
  });

  it("refuse une adresse invalide", () => {
    const result = parseFormData(requestPasswordResetSchema, formData({ email: "awa" }));

    expect(result.ok).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("accepte un nouveau mot de passe confirmé", () => {
    const result = parseFormData(
      resetPasswordSchema,
      formData({
        token: "jeton-recu-par-mail",
        password: "NouveauPass2",
        passwordConfirmation: "NouveauPass2",
      }),
    );

    expect(result.ok).toBe(true);
  });

  it("refuse une confirmation différente", () => {
    const result = parseFormData(
      resetPasswordSchema,
      formData({
        token: "jeton-recu-par-mail",
        password: "NouveauPass2",
        passwordConfirmation: "AutreChose3",
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.passwordConfirmation).toMatch(/identiques/);
  });

  it("refuse un lien sans jeton", () => {
    const result = parseFormData(
      resetPasswordSchema,
      formData({
        token: "",
        password: "NouveauPass2",
        passwordConfirmation: "NouveauPass2",
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.token).toMatch(/invalide ou a expiré/);
  });
});
