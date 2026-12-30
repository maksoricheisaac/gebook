import { describe, expect, it } from "vitest";

import type { WorkStatus } from "./work-status";
import {
  canWithdrawFromReview,
  publicationStages,
  type PublicationStageState,
} from "./work-publication";

const ALL_STATUSES: WorkStatus[] = [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "published",
  "rejected",
  "inactive",
  "archived",
];

const states = (status: WorkStatus): PublicationStageState[] =>
  publicationStages(status).map((stage) => stage.state);

describe("publicationStages", () => {
  it("rend toujours les quatre jalons, dans l'ordre de la maquette", () => {
    for (const status of ALL_STATUSES) {
      expect(publicationStages(status).map((stage) => stage.key)).toEqual([
        "draft",
        "submitted",
        "review",
        "onSale",
      ]);
    }
  });

  it("tient le premier jalon pour franchi quel que soit le statut", () => {
    // L'œuvre existe : le brouillon a forcément été créé.
    for (const status of ALL_STATUSES) {
      expect(states(status)[0]).toBe("done");
    }
  });

  it("n'avance aucun jalon tant que l'œuvre est un brouillon", () => {
    expect(states("draft")).toEqual(["done", "upcoming", "upcoming", "upcoming"]);
  });

  it("distingue l'attente de prise en charge de la relecture en cours", () => {
    expect(publicationStages("submitted")[2]).toMatchObject({
      state: "current",
      caption: "En attente de prise en charge",
    });
    expect(publicationStages("under_review")[2]).toMatchObject({
      state: "current",
      caption: "En cours",
    });
  });

  it("marque la mise en vente comme l'étape courante une fois l'œuvre approuvée", () => {
    expect(states("approved")).toEqual(["done", "done", "done", "current"]);
  });

  it("franchit les quatre jalons une fois l'œuvre publiée", () => {
    expect(states("published")).toEqual(["done", "done", "done", "done"]);
  });

  it("traite le refus comme un état à part, et non comme une attente", () => {
    expect(states("rejected")[2]).toBe("rejected");
    // Un refus ne doit pas se lire comme une relecture encore en cours.
    expect(states("rejected")).not.toContain("current");
  });

  it("garde la mise en vente franchie pour une œuvre retirée ou archivée", () => {
    // Elle a bien été en vente : revenir en arrière réécrirait son histoire.
    expect(publicationStages("inactive")[3]).toMatchObject({
      state: "done",
      caption: "Retirée de la vente",
    });
    expect(publicationStages("archived")[3]).toMatchObject({
      state: "done",
      caption: "Archivée",
    });
  });

  it("ne laisse jamais deux jalons courants à la fois", () => {
    for (const status of ALL_STATUSES) {
      const current = states(status).filter((state) => state === "current");
      expect(current.length).toBeLessThanOrEqual(1);
    }
  });
});

describe("canWithdrawFromReview", () => {
  it("n'autorise le retrait que depuis une œuvre soumise", () => {
    expect(canWithdrawFromReview("submitted")).toBe(true);
  });

  it("refuse le retrait partout ailleurs, comme le backend", () => {
    // `assertAllowedStatus` ne laisse un auteur qu'entre `draft` et
    // `submitted` : proposer le bouton au-delà promettrait une action refusée.
    for (const status of ALL_STATUSES.filter((s) => s !== "submitted")) {
      expect(canWithdrawFromReview(status)).toBe(false);
    }
  });
});
