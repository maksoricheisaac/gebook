import { describe, expect, it } from "vitest";

import {
  blockingSteps,
  canSubmitForReview,
  WIZARD_STEPS,
  wizardIssues,
  type WizardDraftState,
} from "./work-wizard.schema";

const complete: WizardDraftState = {
  title: "L’Échoppe de Poto-Poto",
  authorId: "author-1",
  categoryId: "cat-1",
  shortDescription: "Douze nouvelles, douze clients, une seule boutique.",
  description: "x".repeat(400),
  coverPath: "covers/echoppe.jpg",
  formats: [
    {
      id: "f1",
      formatType: "Numérique",
      price: "2500.00",
      isDigital: true,
      hasFile: true,
    },
    {
      id: "f2",
      formatType: "Broché",
      price: "6500.00",
      isDigital: false,
      hasFile: false,
    },
  ],
};

const draft = (overrides: Partial<WizardDraftState>): WizardDraftState => ({
  ...complete,
  ...overrides,
});

describe("WIZARD_STEPS", () => {
  it("compte les neuf étapes du document, dans l'ordre", () => {
    expect(WIZARD_STEPS).toHaveLength(9);
    expect(WIZARD_STEPS.map((step) => step.key)).toEqual([
      "infos",
      "description",
      "auteur",
      "categorie",
      "couverture",
      "formats",
      "fichiers",
      "prix",
      "verification",
    ]);
  });
});

describe("wizardIssues", () => {
  it("ne signale rien sur une œuvre complète", () => {
    expect(wizardIssues(complete)).toEqual([]);
  });

  it("bloque sans titre", () => {
    const issues = wizardIssues(draft({ title: "   " }));
    expect(issues).toContainEqual({
      step: "infos",
      message: "Le titre est obligatoire.",
      blocking: true,
    });
  });

  it("bloque sans auteur", () => {
    expect(wizardIssues(draft({ authorId: "" })).some((i) => i.blocking)).toBe(true);
  });

  it("bloque une œuvre sans aucun format", () => {
    const issues = wizardIssues(draft({ formats: [] }));
    expect(issues.filter((i) => i.blocking)).toHaveLength(1);
    expect(issues[0].step).toBe("formats");
  });

  it("bloque un format numérique sans fichier", () => {
    const issues = wizardIssues(
      draft({
        formats: [
          {
            id: "f1",
            formatType: "Numérique",
            price: "2500.00",
            isDigital: true,
            hasFile: false,
          },
        ],
      }),
    );
    expect(issues).toContainEqual({
      step: "fichiers",
      message: "Le format Numérique n’a pas de fichier : il ne pourrait pas être livré.",
      blocking: true,
    });
  });

  it("n'exige pas de fichier pour un format livré physiquement", () => {
    const issues = wizardIssues(
      draft({
        formats: [
          {
            id: "f2",
            formatType: "Broché",
            price: "6500.00",
            isDigital: false,
            hasFile: false,
          },
        ],
      }),
    );
    expect(issues.filter((i) => i.step === "fichiers")).toEqual([]);
  });

  it.each(["", "0", "0.00"])("bloque un format au prix « %s »", (price) => {
    const issues = wizardIssues(
      draft({
        formats: [
          { id: "f1", formatType: "Numérique", price, isDigital: true, hasFile: true },
        ],
      }),
    );
    expect(issues.some((i) => i.step === "prix" && i.blocking)).toBe(true);
  });

  it("signale la couverture et le domaine sans jamais bloquer", () => {
    // Le backend ne les exige pas : en faire des obligations inventerait une
    // règle métier.
    const issues = wizardIssues(draft({ coverPath: null, categoryId: "" }));
    expect(issues.some((i) => i.step === "couverture")).toBe(true);
    expect(issues.some((i) => i.step === "categorie")).toBe(true);
    expect(issues.every((i) => !i.blocking)).toBe(true);
  });

  it("conseille d'étoffer une présentation trop courte, sans bloquer", () => {
    const issues = wizardIssues(draft({ description: "Trop court." }));
    const issue = issues.find((i) => i.step === "description");
    expect(issue?.blocking).toBe(false);
    expect(issue?.message).toContain("11 caractères");
  });

  it("ne reproche pas sa longueur à une présentation vide", () => {
    // Une présentation absente et une présentation trop courte ne sont pas le
    // même reproche : les cumuler donnerait deux messages pour un seul champ.
    const issues = wizardIssues(draft({ description: "" }));
    expect(issues.filter((i) => i.step === "description")).toEqual([]);
  });
});

describe("blockingSteps", () => {
  it("ne retient que les étapes à corriger", () => {
    const issues = wizardIssues(draft({ title: "", coverPath: null, formats: [] }));
    expect([...blockingSteps(issues)].sort()).toEqual(["formats", "infos"]);
  });
});

describe("canSubmitForReview", () => {
  it("refuse tant que les droits ne sont pas certifiés", () => {
    expect(canSubmitForReview(wizardIssues(complete), false)).toBe(false);
  });

  it("accepte une œuvre complète dont les droits sont certifiés", () => {
    expect(canSubmitForReview(wizardIssues(complete), true)).toBe(true);
  });

  it("refuse malgré les droits s'il reste un blocage", () => {
    expect(canSubmitForReview(wizardIssues(draft({ formats: [] })), true)).toBe(false);
  });

  it("accepte malgré des conseils non bloquants", () => {
    const issues = wizardIssues(draft({ coverPath: null, categoryId: "" }));
    expect(issues.length).toBeGreaterThan(0);
    expect(canSubmitForReview(issues, true)).toBe(true);
  });
});
