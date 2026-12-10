import { describe, it, expect } from "vitest";
import { initialAppTheme, APP_CSS } from "../src/config/theme.js";
describe("light grey workspace default", () => {
  it("starts light and respects explicit saved settings", () => {
    expect(initialAppTheme()).toBe("light");
    expect(initialAppTheme("dark")).toBe("dark");
    expect(initialAppTheme("light")).toBe("light");
    expect(initialAppTheme("unknown")).toBe("light");
    expect(APP_CSS).toContain("--canvas:#E6E8EB");
  });
});
