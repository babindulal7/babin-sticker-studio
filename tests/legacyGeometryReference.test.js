import { describe, expect, it } from "vitest";
import { TEMPLATES } from "../src/config/tokens.js";
import { LEGACY_GEOMETRY, LEGACY_PROOF_CANDIDATES, legacyGeometryFor } from "../src/utils/legacyGeometryReference.js";
import { exactLegacyTemplate } from "../src/utils/legacyMigration.js";
import { validateCustomSize } from "../src/utils/customDimensions.js";

describe("verified archive geometry", () => {
  it("preserves all eight original sizes separately from production presets", () => {
    expect(Object.values(LEGACY_GEOMETRY).map(({ oldId, w, h }) => [oldId, w, h])).toEqual([
      ["t1", 32, 10],
      ["t1l", 45, 15],
      ["t2", 35, 18],
      ["t2l", 45, 25],
      ["tc", 98, 15],
      ["t2m", 60, 22],
      ["t3", 70, 30],
      ["t4", 100, 45],
    ]);
    expect(TEMPLATES.t2).toMatchObject({ w: 38, h: 19 });
    expect(TEMPLATES.t2m).toMatchObject({ w: 62, h: 29 });
  });
  it("keeps changed legacy sizes held in production migration", () => {
    for (const candidate of LEGACY_PROOF_CANDIDATES) {
      expect(exactLegacyTemplate({ target: candidate.oldId, w: candidate.w, h: candidate.h })).toBeNull();
      expect(validateCustomSize({ w: candidate.w, h: candidate.h, shape: "rect", radius: 0 }).ok).toBe(true);
    }
  });
  it("returns no unknown geometry and never exposes mutable reference records", () => {
    expect(legacyGeometryFor("unknown")).toBeNull();
    expect(legacyGeometryFor("__proto__")).toBeNull();
    const result = legacyGeometryFor("t2");
    result.w = 100;
    expect(legacyGeometryFor("t2").w).toBe(35);
  });
});
