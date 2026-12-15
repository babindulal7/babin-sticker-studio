import { describe, expect, it } from "vitest";
import { planSmartProofBatch, smartProofArtwork } from "../src/utils/smartStickerPrintProof.js";

const brand = (width, height, shape = "rect") => ({
  mode: "branding",
  shape,
  width: String(width),
  height: String(height),
  logo: true,
  text: "",
  number: "",
  sequence: false,
});
const draft = (settings, qty = 1) => ({ settings, qty, overrides: {} });

describe("smart sticker print proof", () => {
  it.each([
    ["A4", 210, 297],
    ["A3", 297, 420],
  ])("packs mixed sizes on %s", (paper, w, h) => {
    const plan = planSmartProofBatch(
      [draft(brand(20, 10), 4), draft(brand(40, 40, "circle"), 3), draft(brand(100, 40), 2)],
      { paper }
    );
    expect(plan).toMatchObject({ previewOnly: true, ok: true, requested: 9, placed: 9 });
    const ids = new Set();
    for (const page of plan.pages) {
      expect(page.widthMm).toBe(w);
      expect(page.heightMm).toBe(h);
      for (const [i, a] of page.items.entries()) {
        ids.add(a.item.id);
        expect(a.x).toBeGreaterThanOrEqual(5);
        expect(a.y).toBeGreaterThanOrEqual(5);
        expect(a.x + a.w).toBeLessThanOrEqual(w - 5 + 1e-6);
        expect(a.y + a.h).toBeLessThanOrEqual(h - 5 + 1e-6);
        for (const b of page.items.slice(i + 1)) {
          expect(
            Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) <= 1e-6 ||
              Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) <= 1e-6
          ).toBe(true);
        }
      }
    }
    expect(ids.size).toBe(9);
  });
  it("uses exact continuous roll lengths and refuses oversize labels", () => {
    const plan = planSmartProofBatch([draft(brand(50, 20), 2)], { paper: "Roll", rollWidth: 80, gap: 2 });
    expect(plan).toMatchObject({ previewOnly: true, ok: true, rollLengthMm: 42, placed: 2 });
    const blocked = planSmartProofBatch([draft(brand(100, 20))], { paper: "Roll", rollWidth: 80 });
    expect(blocked).toMatchObject({ ok: false, placed: 0 });
    expect(blocked.errors[0]).toContain("wider");
  });
  it("keeps numbered branding copies distinct", () => {
    const plan = planSmartProofBatch([draft({ ...brand(50, 40), number: "BR-009", sequence: true }, 3)]);
    expect(plan.ok).toBe(true);
    const numbers = plan.pages.flatMap((page) =>
      page.items.map((p) => p.item.art.layers.find((l) => l.id === "number").value)
    );
    expect(numbers.sort()).toEqual(["BR-009", "BR-010", "BR-011"]);
  });
  it("warns about unreadable text and QR instead of enabling output", () => {
    expect(smartProofArtwork({ ...brand(10, 8), logo: false, text: "A".repeat(120) }).errors.length).toBeGreaterThan(0);
    expect(
      smartProofArtwork({ ...brand(10, 8), mode: "equipment", logo: false, qr: "CAM-001" }, {}, { paper: "Roll" })
        .errors.length
    ).toBeGreaterThan(0);
  });
  it("rejects excessive quantities and invalid paper", () => {
    expect(() => planSmartProofBatch([draft(brand(50, 20), 51)])).toThrow();
    expect(() => planSmartProofBatch([draft(brand(50, 20))], { paper: "unknown" })).toThrow();
  });
});
