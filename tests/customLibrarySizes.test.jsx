// Custom sizes on a Library row: the geometry rules, the row's size list, and the refusal to queue them.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { customTemplateId, parseCustomTemplate, customGeometryFor } from "../src/utils/customTemplate.js";
import { isSizeId, preferredSizes, togglePreferredSize, appendLibraryBatch } from "../src/utils/libraryBatch.js";
import { addToQueue } from "../src/utils/queueAdd.js";
import { CustomSizeEditor } from "../src/components/library/CustomSizeEditor.jsx";

const circle = customTemplateId({ shape: "circle", w: 50, h: 50, radius: 0 });
const oval = customTemplateId({ shape: "oval", w: 60, h: 30, radius: 0 });
const rounded = customTemplateId({ shape: "rounded", w: 60, h: 30, radius: 2 });
const item = { id: "cam", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };

describe("custom size identifiers", () => {
  it("round-trip circles and ovals exactly", () => {
    expect(parseCustomTemplate(circle)).toMatchObject({ shape: "circle", w: 50, h: 50, custom: true });
    expect(parseCustomTemplate(oval)).toMatchObject({ shape: "oval", w: 60, h: 30 });
    expect(parseCustomTemplate(rounded)).toMatchObject({ shape: "rounded", radius: 2 });
  });

  it("refuses a circle whose width and height differ, and corners on a shape that has none", () => {
    expect(() => customTemplateId({ shape: "circle", w: 50, h: 40, radius: 0 })).toThrow(/one size/);
    expect(() => customTemplateId({ shape: "oval", w: 60, h: 30, radius: 2 })).toThrow(/Only a rounded/);
  });

  it("keeps the proof limits: 45 to 120 mm wide, 25 to 100 mm high", () => {
    expect(() => customTemplateId({ shape: "rect", w: 40, h: 40, radius: 0 })).toThrow(/45–120 mm wide/);
    expect(() => customTemplateId({ shape: "oval", w: 60, h: 20, radius: 0 })).toThrow(/25–100 mm high/);
  });

  it("does not read a malformed identifier as a size", () => {
    expect(parseCustomTemplate("custom-circle-500-400-0")).toBeNull();
    expect(parseCustomTemplate("custom-cable-980-150-0")).toBeNull();
  });
});

describe("customGeometryFor (the Library editor's check)", () => {
  it("gives the identifier for valid dimensions", () => {
    const result = customGeometryFor({ shape: "circle", w: 50, h: 50 });
    expect(result.ok).toBe(true);
    expect(result.id).toBe(circle);
  });

  it("explains an out-of-range width in plain words", () => {
    const result = customGeometryFor({ shape: "rect", w: 40, h: 40 });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatch(/45–120 mm wide/);
  });

  it("asks for a number when the field is blank", () => {
    const result = customGeometryFor({ shape: "oval", w: "", h: 30 });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatch(/number of mm/);
  });
});

describe("a row's size list", () => {
  it("accepts a valid custom size and refuses a malformed one", () => {
    expect(isSizeId(oval)).toBe(true);
    expect(isSizeId("custom-rect-bad")).toBe(false);
    expect(isSizeId("t9z")).toBe(false);
  });

  it("keeps custom sizes beside the standard ones, and drops malformed ones", () => {
    const row = { ...item, preferredStickerSizes: ["t3", oval, "custom-rect-bad"] };
    expect(preferredSizes(row)).toEqual(["t3", oval]);
  });

  it("adds a custom size next to the others when toggled on", () => {
    const row = { ...item, preferredStickerSizes: ["t3"] };
    expect(togglePreferredSize(row, oval)).toEqual(["t3", oval]);
  });
});

describe("custom sizes cannot be queued yet", () => {
  it("refuses a queue batch that includes a custom size, and names the reason", () => {
    const request = { item, sizes: [oval], mode: "copies", quantities: { [oval]: 1 } };
    expect(() => appendLibraryBatch([], [request], {}, [item])).toThrow(/preview-only/);
  });

  it("refuses a single queue line for a custom size", () => {
    expect(() =>
      addToQueue([], { item, templateId: oval, count: 1, sequenceConfig: { enabled: false }, options: {} })
    ).toThrow(/preview-only/);
  });
});

describe("CustomSizeEditor", () => {
  it("asks for one diameter for a circle", () => {
    const html = renderToStaticMarkup(<CustomSizeEditor initialId={circle} onClose={() => {}} onSave={() => {}} />);
    expect(html).toContain('aria-label="Diameter in mm"');
    expect(html).not.toContain('aria-label="Height in mm"');
  });

  it("shows the corner radius only for a rounded rectangle", () => {
    const html = renderToStaticMarkup(<CustomSizeEditor initialId={rounded} onClose={() => {}} onSave={() => {}} />);
    expect(html).toContain('aria-label="Corner radius in mm"');
    const plain = renderToStaticMarkup(<CustomSizeEditor onClose={() => {}} onSave={() => {}} />);
    expect(plain).not.toContain('aria-label="Corner radius in mm"');
  });
});
