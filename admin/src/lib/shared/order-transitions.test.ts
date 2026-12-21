import { describe, expect, it } from "vitest";

import {
  allowedTransitions,
  canRefund,
  isPayable,
  orderStatusTone,
} from "./order-transitions";

describe("order-transitions", () => {
  it("retourne le ton attendu pour chaque statut connu et neutral par défaut", () => {
    expect(orderStatusTone("pending")).toBe("warning");
    expect(orderStatusTone("awaiting_payment")).toBe("warning");
    expect(orderStatusTone("paid")).toBe("success");
    expect(orderStatusTone("delivered")).toBe("success");
    expect(orderStatusTone("processing")).toBe("info");
    expect(orderStatusTone("shipped")).toBe("info");
    expect(orderStatusTone("failed")).toBe("danger");
    expect(orderStatusTone("cancelled")).toBe("neutral");
    expect(orderStatusTone("unknown")).toBe("neutral");
  });

  it("identifie les statuts encore payables", () => {
    expect(isPayable("pending")).toBe(true);
    expect(isPayable("awaiting_payment")).toBe(true);
    expect(isPayable("failed")).toBe(true);
    expect(isPayable("paid")).toBe(false);
    expect(isPayable("cancelled")).toBe(false);
  });

  it("bloque les cibles réservées (paid, refunded) dans allowedTransitions", () => {
    expect(allowedTransitions("pending")).toEqual(["awaiting_payment", "cancelled"]);
    expect(allowedTransitions("awaiting_payment")).toEqual(["failed", "cancelled"]);
    expect(allowedTransitions("paid")).toEqual(["processing"]);
    expect(allowedTransitions("delivered")).toEqual([]);
    expect(allowedTransitions("cancelled")).toEqual([]);
  });

  it("indique canRefund uniquement pour les statuts remboursables", () => {
    expect(canRefund("paid")).toBe(true);
    expect(canRefund("processing")).toBe(true);
    expect(canRefund("shipped")).toBe(true);
    expect(canRefund("delivered")).toBe(true);
    expect(canRefund("pending")).toBe(false);
    expect(canRefund("refunded")).toBe(false);
  });
});
