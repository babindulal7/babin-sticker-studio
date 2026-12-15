import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { normalizeRowDensity, RowDensityControl } from "../src/components/common/RowDensityControl.jsx";

describe("card workspace row density", () => {
  it("accepts only the supported display densities", () => {
    for (const density of ["compact", "standard", "comfortable"]) {
      expect(normalizeRowDensity(density)).toBe(density);
    }
    for (const invalid of [null, undefined, "broken", {}, 10]) {
      expect(normalizeRowDensity(invalid)).toBe("standard");
    }
  });

  it("names each workspace preference and renders every choice", () => {
    const out = renderToStaticMarkup(
      <RowDensityControl workspace="Print Queue" density="compact" onChange={() => {}} />
    );
    expect(out).toContain('aria-label="Print Queue row density"');
    expect(out).toContain('value="compact" selected=""');
    expect(out).toContain('value="standard"');
    expect(out).toContain('value="comfortable"');
  });
});
