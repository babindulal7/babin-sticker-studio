import { describe, expect, it } from "vitest";
import { brandingNumberAt, smartStickerLayout } from "../src/utils/smartStickerLayout.js";

describe("adaptive sticker geometry preflight", () => {
  it.each(["rect", "rounded", "circle", "oval"])("%s keeps every optional field inside the safe shape", (shape) => {
    const w = 40;
    const h = shape === "circle" ? 40 : 25;
    for (let mask = 1; mask < 16; mask++) {
      const { layers } = smartStickerLayout({
        w,
        h,
        shape,
        radius: shape === "rounded" ? 2 : 0,
        inset: 2,
        logo: Boolean(mask & 1),
        name: mask & 2 ? "Camera" : "",
        sku: mask & 4 ? "CAM-001" : "",
        qr: mask & 8 ? "CAM-001" : "",
      });
      expect(layers.length).toBe(mask.toString(2).replace(/0/g, "").length);
      for (const a of layers) {
        expect(a.x).toBeGreaterThanOrEqual(2 - 1e-7);
        expect(a.y).toBeGreaterThanOrEqual(2 - 1e-7);
        expect(a.x + a.w).toBeLessThanOrEqual(w - 2 + 1e-7);
        expect(a.y + a.h).toBeLessThanOrEqual(h - 2 + 1e-7);
        if (shape === "circle" || shape === "oval") {
          for (const x of [a.x, a.x + a.w]) {
            for (const y of [a.y, a.y + a.h]) {
              expect(((x - w / 2) / (w / 2 - 2)) ** 2 + ((y - h / 2) / (h / 2 - 2)) ** 2).toBeLessThanOrEqual(1 + 1e-7);
            }
          }
        }
        if (a.id === "qr") expect(a.w).toBeCloseTo(a.h);
        if (a.id === "logo") expect(a.w / a.h).toBeCloseTo(600 / 393);
      }
      for (const [i, a] of layers.entries()) {
        for (const b of layers.slice(i + 1)) {
          expect(
            Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) <= 1e-7 ||
              Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) <= 1e-7
          ).toBe(true);
        }
      }
    }
  });

  it("expands a logo when text and number are removed", () => {
    const base = { w: 50, h: 20, mode: "branding" };
    const single = smartStickerLayout(base).layers;
    const combined = smartStickerLayout({ ...base, text: "CAMERA", number: "001" }).layers;
    expect(single.map((a) => a.id)).toEqual(["logo"]);
    expect(combined.map((a) => a.id)).toEqual(["logo", "text", "number"]);
    expect(single[0].w).toBeGreaterThan(combined[0].w);
  });

  it("preserves leading zeros in branding number sequences", () => {
    expect(brandingNumberAt("BR-009", 2)).toBe("BR-011");
    expect(brandingNumberAt("001", 0)).toBe("001");
    expect(() => brandingNumberAt("BR", 1)).toThrow();
  });
});
