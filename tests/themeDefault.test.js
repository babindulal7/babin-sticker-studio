import { describe, it, expect } from "vitest";
import { initialAppTheme, APP_CSS } from "../src/config/theme.js";
describe("light grey workspace default", () => {
  it("starts light and respects explicit saved settings", () => {
    expect(initialAppTheme()).toBe("light");
    expect(initialAppTheme("dark")).toBe("dark");
    expect(initialAppTheme("light")).toBe("light");
    expect(initialAppTheme("unknown")).toBe("light");
    // --canvas is the page background (Skin); the grey artwork stage is --preview-bg.
    expect(APP_CSS).toContain("--canvas:#F7F7F8;");
    expect(APP_CSS).toContain("--preview-bg:#E6E8EB;");
  });

  it("injects the stylesheet once: one :root block per theme", () => {
    expect(APP_CSS.match(/:root\{color-scheme:light;/g)).toHaveLength(1);
    expect(APP_CSS.match(/:root\[data-theme="dark"\]\{color-scheme:dark;/g)).toHaveLength(1);
  });

  it("keeps every legacy variable defined as an alias", () => {
    for (const name of ["bg", "card", "surface2", "control", "control2", "muted", "blue", "gray", "green", "orange"]) {
      expect(APP_CSS, name).toMatch(new RegExp(`--${name}:var\\(--[a-z0-9-]+\\);`));
    }
  });
});
