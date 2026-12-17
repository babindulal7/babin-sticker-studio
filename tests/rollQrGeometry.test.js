// A side-logo QR on a thermal roll must keep the roll's minimum dot size (3 dots at the roll's resolution), not the
// sheet's. Roll-row labels and the job planner both pass the paper through, so the planned and printed QR match.
import { describe, it, expect } from "vitest";
import { labelQrGeometry, SIDE_LOGO_TEMPLATE_IDS } from "../src/utils/codeGeometry.js";

const PAYLOAD = "https://example.com/item/CAM-01";

describe("side-logo QR minimum dot size by paper", () => {
  it("uses the roll minimum at the roll's resolution", () => {
    for (const id of SIDE_LOGO_TEMPLATE_IDS) {
      const geometry = labelQrGeometry(id, PAYLOAD, { paperSize: "Roll", rollDpi: 203 });
      expect(geometry, id).not.toBeNull();
      expect(geometry.minModuleMm, id).toBeCloseTo(0.375, 3);
    }
  });

  it("keeps the sheet minimum for sheet paper", () => {
    const geometry = labelQrGeometry("t2l", PAYLOAD, { paperSize: "A4" });
    expect(geometry.minModuleMm).toBe(0.25);
  });

  it("the sheet minimum stays the default when no paper is given", () => {
    const geometry = labelQrGeometry("t2l", PAYLOAD);
    expect(geometry.minModuleMm).toBe(0.25);
  });
});
