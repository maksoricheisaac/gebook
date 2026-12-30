import { describe, expect, it } from "vitest";

import {
  awaitsReviewDecision,
  canPublishAfterReview,
  EMPTY_REVIEW_CHECKS,
  isUsableRejectionReason,
  REVIEW_CHECKS,
} from "./work-review";

describe("canPublishAfterReview", () => {
  it("retient la publication tant qu’un point manque", () => {
    expect(canPublishAfterReview(EMPTY_REVIEW_CHECKS)).toBe(false);
    expect(
      canPublishAfterReview({ ...EMPTY_REVIEW_CHECKS, cover: true, file: true }),
    ).toBe(false);
  });

  it("déverrouille quand les quatre points sont faits", () => {
    const all = { cover: true, presentation: true, file: true, price: true };

    expect(canPublishAfterReview(all)).toBe(true);
  });

  it("reprend les quatre points du document, dans son ordre", () => {
    expect(REVIEW_CHECKS.map((check) => check.label)).toEqual([
      "Couverture conforme",
      "Présentation relue",
      "Fichier ouvert et vérifié",
      "Prix cohérent",
    ]);
  });
});

describe("awaitsReviewDecision", () => {
  it("couvre les deux états d’attente", () => {
    expect(awaitsReviewDecision("submitted")).toBe(true);
    expect(awaitsReviewDecision("under_review")).toBe(true);
  });

  it("ne s’applique pas à une œuvre déjà tranchée ou jamais soumise", () => {
    for (const status of ["draft", "approved", "published", "rejected"] as const) {
      expect(awaitsReviewDecision(status)).toBe(false);
    }
  });
});

describe("isUsableRejectionReason", () => {
  it("refuse un motif vide ou trop court", () => {
    expect(isUsableRejectionReason("")).toBe(false);
    expect(isUsableRejectionReason("   ")).toBe(false);
    expect(isUsableRejectionReason("Refusé")).toBe(false);
  });

  it("accepte un motif que l’auteur peut comprendre", () => {
    expect(isUsableRejectionReason("La couverture est illisible.")).toBe(true);
  });
});
