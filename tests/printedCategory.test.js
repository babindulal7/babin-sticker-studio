import { describe, it, expect } from "vitest";
import { getEquipmentType, suggestTemplate, CAT_TEMPLATE } from "../src/config/tokens.ts";

// The printed category badge and the suggested template must match what the app printed before the
// TypeScript migration. Categories outside the ten base types print as Accessories.
describe("printed category and suggested template", () => {
  it("keeps the base categories as themselves", () => {
    expect(getEquipmentType("Camera", "")).toBe("Camera");
    expect(getEquipmentType("Other", "")).toBe("Other");
  });

  it("prints a non-base category as Accessories, not as its own name", () => {
    expect(getEquipmentType("Case", "Rain cover")).toBe("Accessories");
    expect(getEquipmentType("Cable", "")).toBe("Accessories");
    expect(getEquipmentType("Gimbal", "")).toBe("Accessories");
  });

  it("suggests the same templates as before the migration", () => {
    expect(suggestTemplate("Case", "Rain cover")).toBe("t1");
    expect(suggestTemplate("Other", "Rain cover")).toBe("t3");
    expect(suggestTemplate("Camera", "")).toBe("t3");
    expect(suggestTemplate("Cable", "HDMI")).toBe("tc");
  });

  it("has no template default for Other", () => {
    expect(CAT_TEMPLATE.Other).toBeUndefined();
  });
});
