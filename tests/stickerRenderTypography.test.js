import { describe, it, expect } from "vitest";
import * as tokens from "../src/config/tokens.js";
import { DEFAULT_LOGO_WHITE } from "../src/config/defaultLogo.js";

describe("Sticker Typography & Auto-Fitting", () => {
  // The px font-size helpers had no caller left: sticker type is sized by the layout, so they are not exported.
  it("no longer exports the unused legacy px font-size helpers", () => {
    expect(tokens).not.toHaveProperty("calculateFitSkuFontSize");
    expect(tokens).not.toHaveProperty("calculateSmartFontSizes");
  });

  describe("Brand Logo Validity", () => {
    it("provides a valid, non-empty, and standards-compliant SVG data URI for DEFAULT_LOGO_WHITE", () => {
      expect(DEFAULT_LOGO_WHITE).toBeDefined();
      expect(DEFAULT_LOGO_WHITE.startsWith("data:image/svg+xml")).toBe(true);
      expect(DEFAULT_LOGO_WHITE.length).toBeGreaterThan(100);

      // Decode and verify valid SVG markup
      const decoded = decodeURIComponent(DEFAULT_LOGO_WHITE.replace(/^data:image\/svg\+xml;utf8,/, ""));
      expect(decoded).toContain("<svg");
      expect(decoded).toContain("BABIN");
      expect(decoded).toContain("RENTALS");
      expect(decoded).toContain("</svg>");
    });
  });
});
