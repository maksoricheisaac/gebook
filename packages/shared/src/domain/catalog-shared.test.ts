import { describe, expect, it } from "vitest";

import { authorInitials, isFormatType } from "./catalog-shared";

describe("catalog-shared", () => {
  it("valide les formats supportés", () => {
    expect(isFormatType("pdf")).toBe(true);
    expect(isFormatType("paper")).toBe(true);
    expect(isFormatType("epub")).toBe(false);
    expect(isFormatType("")).toBe(false);
  });

  it("calcule les initiales d'un nom de plume sur au plus deux mots", () => {
    expect(authorInitials("Sony Labou Tansi")).toBe("SL");
    expect(authorInitials("Mariama Bâ")).toBe("MB");
    expect(authorInitials("  Koulsy  ")).toBe("K");
    expect(authorInitials("")).toBe("");
  });
});
