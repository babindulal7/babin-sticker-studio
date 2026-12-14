import { describe, expect, it } from "vitest";
import { customGeometryFor } from "../src/utils/customTemplate.js";

describe("custom size radius validation", () => {
  it("names the corner radius when the rounded shape radius is blank", () => {
    const result = customGeometryFor({ shape: "rounded", w: 60, h: 40, radius: "" });
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual(["Corner radius must be a number of mm."]);
  });
});
