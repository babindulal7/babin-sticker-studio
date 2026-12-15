import { describe, expect, it } from "vitest";
import { smartStickerLayout } from "../src/utils/smartStickerLayout.js";
import { applySmartOverrides, layerAdjustment, proofPresetList } from "../src/utils/smartStickerEdits.js";

describe("manual smart sticker edits", () => {
  it.each(["rect", "rounded", "circle", "oval"])("validates movement and resize on %s", (shape) => {
    const plan = {
      w: 40,
      h: 40,
      shape,
      radius: shape === "rounded" ? 2 : 0,
      layers: [
        { id: "qr", x: 13, y: 13, w: 10, h: 10 },
        { id: "name", x: 13, y: 25, w: 10, h: 4 },
      ],
    };
    const qr = plan.layers[0];
    const moved = applySmartOverrides(plan, { qr: layerAdjustment(qr, { w: 9, x: 14 }) }, 2);
    expect(moved.layers[0]).toMatchObject({ x: 14, w: 9, h: 9 });
    expect(plan.layers[0]).toMatchObject({ x: 13, w: 10, h: 10 });
    expect(() => applySmartOverrides(plan, { qr: { x: 0, y: 0, w: 10, h: 10 } })).toThrow();
    expect(() => applySmartOverrides(plan, { qr: { x: 13, y: 13, w: 10, h: 9 } })).toThrow();
    expect(() => applySmartOverrides(plan, { qr: { x: 13, y: 25, w: 10, h: 10 } })).toThrow();
    expect(() => applySmartOverrides(plan, { logo: qr })).toThrow();
  });

  it("resizes the original logo without stretching", () => {
    const [logo] = smartStickerLayout({ w: 50, h: 20, mode: "branding" }).layers;
    const edited = layerAdjustment(logo, { w: logo.w / 2 });
    expect(edited.w / edited.h).toBeCloseTo(600 / 393);
  });
});

describe("saved proof designs", () => {
  const settings = {
    mode: "branding",
    shape: "rect",
    width: "50",
    height: "20",
    logo: true,
    name: "",
    sku: "",
    qr: "",
    text: "CAMERA",
    number: "001",
    sequence: true,
  };
  const preset = { title: "Case label", settings, overrides: {} };
  const library = (presets) => ({ schema: "babin.smart-proof.v1", presets });

  it("round trips a design with optional branding fields", () => {
    expect(proofPresetList(JSON.parse(JSON.stringify(library([preset]))))).toEqual([preset]);
    expect(proofPresetList(null)).toEqual([]);
  });

  it("rejects duplicate names, invalid dimensions and unsafe stored geometry", () => {
    expect(() => proofPresetList(library([preset, { ...preset, title: "CASE LABEL" }]))).toThrow();
    expect(() => proofPresetList(library([{ ...preset, settings: { ...settings, width: "0" } }]))).toThrow();
    expect(() =>
      proofPresetList(library([{ ...preset, overrides: { logo: { x: -1, y: 0, w: 10, h: 10 } } }]))
    ).toThrow();
  });
});
