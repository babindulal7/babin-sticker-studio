import { describe, expect, it } from "vitest";
import { TEMPLATES } from "../src/config/tokens.js";
import { MANUAL_STICKER_GROUPS, manualStickerPreset } from "../src/utils/manualStickerPresets.js";
import { manualLabelItem, manualLabelProblems } from "../src/utils/manualLabels.js";

describe("organized non-product sticker presets", () => {
  const entries = Object.values(MANUAL_STICKER_GROUPS).flat();

  it("covers location and operational labels without inventing printable geometry", () => {
    expect(MANUAL_STICKER_GROUPS.location.map((entry) => entry.id)).toContain("rack");
    expect(MANUAL_STICKER_GROUPS.location.map((entry) => entry.id)).toContain("shelf");
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
    for (const entry of entries) {
      expect(TEMPLATES[entry.templateId]).toBeDefined();
      expect(manualStickerPreset(entry.id)).toBe(entry);
      const fields = { title: entry.exampleTitle, badge: entry.badge, code: entry.exampleCode };
      expect(manualLabelProblems(fields)).toEqual([]);
      expect(manualLabelItem(fields).manual).toBe(true);
    }
    expect(manualStickerPreset("unknown")).toBeNull();
  });

  it("continues to refuse a code that belongs to equipment", () => {
    expect(
      manualLabelProblems(
        { title: "Rack A", code: "CAM-FX3-01", badge: "RACK" },
        { items: [{ name: "FX3", sku: "CAM-FX3-01" }] }
      )
    ).not.toEqual([]);
  });
});
