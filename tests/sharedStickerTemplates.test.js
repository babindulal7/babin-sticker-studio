import { describe, expect, it } from "vitest";
import catalog from "../src/config/sharedStickerTemplates.v1.json";
import { TEMPLATES } from "../src/config/tokens.js";
import { previewOsFile, appendOsLabels } from "../src/utils/osUnitImport.js";
const unit = {
  unit_id: "11111111-1111-4111-8111-111111111111",
  product_id: "22222222-2222-4222-8222-222222222222",
  asset_code: "EQ999999",
  asset_tag: "EQ999999-09",
  name: "Synthetic camera",
  category: "Camera",
  status: "In Stock",
  serial_no: null,
  short_name: null,
};
const hint = {
  catalog: "babin.sticker-template-catalog.v1",
  id: "t2x",
  width_mm: 51,
  height_mm: 25,
};
const read = (template_hint) => {
  const s = JSON.stringify({
    schema: "babin.unit-labels.v1",
    units: [unit],
    ...(template_hint === undefined ? {} : { template_hint }),
  });
  return previewOsFile(s, new TextEncoder().encode(s).length);
};
describe("Shared template contract", () => {
  it("matches every current Studio template's exact physical geometry", () => {
    expect(catalog.templates.map((t) => t.id).sort()).toEqual(Object.keys(TEMPLATES).sort());
    for (const t of catalog.templates.filter((t) => TEMPLATES[t.id].studioOnly)) expect(t.selectable_for_os).toBe(false);
    for (const t of catalog.templates)
      expect(TEMPLATES[t.id]).toMatchObject({
        name: t.name,
        w: t.width_mm,
        h: t.height_mm,
        bleed: t.bleed_mm,
        safe: t.safe_inset_mm,
      });
  });
  it("preserves old files and automatic recommendations", () => {
    expect(appendOsLabels([], read(undefined).labels, () => "t3").queue[0].templateId).toBe("t3");
  });
  it("uses the exact chosen template without renumbering or changing quantity", () => {
    const q = appendOsLabels([], read(hint).labels, () => "t3").queue[0];
    expect(q).toMatchObject({
      templateId: "t2x",
      qty: 1,
      item: { sku: unit.asset_tag, osUnitId: unit.unit_id },
    });
  });
  it("fails closed on unsupported catalog, dimensions, small and text-only presets", () => {
    for (const bad of [
      { ...hint, width_mm: 50 },
      { ...hint, catalog: "v2" },
      { ...hint, id: "tq" },
      { ...hint, id: "t1" },
      { ...hint, id: "tsq", width_mm: 40, height_mm: 40 },
      { ...hint, id: "tcr", width_mm: 30, height_mm: 30 },
      { ...hint, id: "tov", width_mm: 51, height_mm: 25 },
      { ...hint, id: "constructor" },
      { ...hint, theme: "dark" },
    ])
      expect(() => read(bad)).toThrow();
  });
  it("does not silently replace an existing queued layout", () => {
    const q = appendOsLabels([], read(undefined).labels, () => "t3").queue;
    expect(() => appendOsLabels(q, read(hint).labels, () => "t3")).toThrow(/another template/);
    expect(q[0].templateId).toBe("t3");
  });
});
