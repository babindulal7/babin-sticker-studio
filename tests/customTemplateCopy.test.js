import { describe, it, expect } from "vitest";
import { customGeometryFor, parseCustomTemplate } from "../src/utils/customTemplate.js";

// User-facing copy for custom sizes: plain words, and no internal terms such as "geometry proof".
describe("custom size copy", () => {
  it("says the allowed size range in plain words", () => {
    const result = customGeometryFor({ shape: "rect", w: 30, h: 20 });
    expect(result.ok).toBe(false);
    const message = result.errors.join(" ");
    expect(message).toBe(
      "Custom sizes must be 45\u2013120 mm wide and 25\u2013100 mm high. Other sizes cannot be checked yet."
    );
    expect(message).not.toContain("geometry proof");
  });

  it("describes a custom size as preview only, without internal wording", () => {
    const template = parseCustomTemplate("custom-rect-450-250-0");
    expect(template).not.toBeNull();
    expect(template.desc).toBe("Preview only for now. Custom sizes cannot be printed yet.");
  });
});

describe("custom size radius copy", () => {
  it("names a blank corner radius, not the width step", () => {
    const result = customGeometryFor({ shape: "rounded", w: 60, h: 40, radius: "" });
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual(["Corner radius must be a number of mm."]);
  });
});
