import { describe, expect, it } from "vitest";
import {
  assessReferenceFit,
  buildSizeRecommendationIndex,
  productSizeRecommendation,
} from "../src/utils/productSizeRecommendations.js";

const fixture = (rows) =>
  [
    "name Category Recommended Sticker Size",
    ...rows,
    "Thermal roll sizes (ER-L41 printer)",
    'Ignore large 2.0" x 1.0" (approx 51mm x 25mm)',
  ].join("\n");
const small = 'small 1.5" x 0.75" (approx 38mm x 19mm)';
const large = 'large 2.0" x 1.0" (approx 51mm x 25mm)';
const medium = 'medium 2.0" x 0.75" (approx 51mm x 19mm)';

describe("product size advisory", () => {
  it("deduplicates exact matches and never fuzzy matches", () => {
    const index = buildSizeRecommendationIndex(fixture([`Camera Kit ${small}`, ` CAMERA   KIT ${small}`]));
    expect(productSizeRecommendation("camera kit", index)).toEqual({
      status: "advisory",
      category: "small",
      widthMm: 38,
      heightMm: 19,
      templateId: "t2",
    });
    expect(productSizeRecommendation("camera", index)).toBeNull();
    expect(productSizeRecommendation("Ignore", index)).toBeNull();
  });
  it("holds contradictory, malformed and incomplete rows", () => {
    const index = buildSizeRecommendationIndex(
      fixture([
        `A ${small}`,
        `A ${large}`,
        "B medium",
        "C",
        `C ${large}`,
        'D large large 2.0" x 1.0" (approx 51mm x 25mm)',
      ])
    );
    for (const name of ["A", "B", "C", "D"])
      expect(productSizeRecommendation(name, index)).toEqual({ status: "review" });
  });
  it("does not substitute an approximate template", () => {
    const index = buildSizeRecommendationIndex(
      fixture([`Lens ${medium}`, 'Cable micro 5mm x 20mm (approx 0.2" x 0.8")'])
    );
    expect(productSizeRecommendation("Lens", index)).toMatchObject({ widthMm: 51, heightMm: 19, templateId: null });
    expect(productSizeRecommendation("Cable", index)).toMatchObject({ widthMm: 20, heightMm: 5, templateId: null });
  });
  it("reads the real reference and returns independent results", () => {
    expect(productSizeRecommendation("Sony FX3A Camera Kit")).toMatchObject({ templateId: "t2x" });
    const result = productSizeRecommendation("Sony NP-FZ100 (Sony A7series/ Fx series Battery)");
    expect(result).toMatchObject({ templateId: "t2" });
    result.templateId = "t4";
    expect(productSizeRecommendation("Sony NP-FZ100 (Sony A7series/ Fx series Battery)").templateId).toBe("t2");
  });
  it("accepts tab-separated headers and CRLF rows from the legacy reference", () => {
    const index = buildSizeRecommendationIndex(
      [
        "name\tCategory\tRecommended Sticker Size",
        `Camera\t${large}`,
        "Sony Alpha 7V\tA7V\tmedium",
        "Thermal roll sizes (ER-L41 printer)",
      ].join("\r\n")
    );
    expect(productSizeRecommendation("Camera", index)).toMatchObject({ templateId: "t2x" });
    const tabbedName = buildSizeRecommendationIndex(
      [
        "name\tCategory\tRecommended Sticker Size",
        `Camera small kit\tlarge\t2.0" x 1.0" (approx 51mm x 25mm)`,
        "Thermal roll sizes",
      ].join("\n")
    );
    expect(productSizeRecommendation("Camera small kit", tabbedName)).toMatchObject({ templateId: "t2x" });
    expect(productSizeRecommendation("Sony Alpha 7V A7V", index)).toEqual({ status: "review" });
  });
  it("fails closed if reference boundaries are missing", () => {
    expect(buildSizeRecommendationIndex("unstructured text").size).toBe(0);
  });
});

describe("measured product reference fit", () => {
  const reference = { status: "advisory", widthMm: 51, heightMm: 25, templateId: "t2x" };
  it("requires measurements and never overrides the authoritative placement check", () => {
    expect(assessReferenceFit(reference)).toBe("measure");
    expect(assessReferenceFit(reference, { widthMm: 80, heightMm: 40, placementOk: false })).toBe("blocked");
    expect(assessReferenceFit(reference, { widthMm: 50, heightMm: 40, placementOk: true })).toBe("not-fit");
    expect(assessReferenceFit(reference, { widthMm: 51, heightMm: 25, placementOk: true })).toBe("candidate");
  });
  it("holds unavailable exact presets and ambiguous references", () => {
    expect(assessReferenceFit({ ...reference, templateId: null })).toBe("no-preset");
    expect(assessReferenceFit({ status: "review" })).toBe("review");
    expect(assessReferenceFit(null)).toBeNull();
  });
});
