import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StockProfileEditor } from "../src/components/print/StockProfileEditor.jsx";
import { presetMediaProfiles } from "../src/utils/mediaProfiles.js";

// Smoke tests: the stock picker names the stock in use, lists the stock choices for its paper,
// and offers the edit form for it. The saving rules are covered in mediaProfiles.test.js.

const preset = (id) => presetMediaProfiles().find((p) => p.id === id);

describe("stock profile editor", () => {
  it("names the stock in use, lists its choices and offers the edit form", () => {
    const die = preset("media-thermal-62x29-die-cut");
    const html = renderToStaticMarkup(
      <StockProfileEditor
        media={die}
        profiles={[preset("media-thermal-continuous"), die]}
        onChoose={() => {}}
        onSave={() => {}}
      />
    );
    expect(html).toContain("Stock profile");
    expect(html).toContain("Thermal roll 62 x 29 mm, die-cut");
    expect(html).toContain("Thermal roll, continuous");
    expect(html).toContain("Edit this stock profile");
    expect(html).toContain("Label width, mm");
    expect(html).toContain("Save as new stock");
  });

  it("shows a loading line until the saved stock has loaded", () => {
    const html = renderToStaticMarkup(
      <StockProfileEditor media={null} profiles={[]} onChoose={() => {}} onSave={() => {}} />
    );
    expect(html).toContain("Loading stock profiles");
  });
});
