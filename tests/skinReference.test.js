import { describe, expect, it } from "vitest";
import { SKIN_DARK, SKIN_LIGHT, SKIN_LAYOUT, SKIN_STATUS } from "../src/config/skinReference.js";
import { APP_CSS, DARK, LIGHT } from "../src/config/theme.js";

describe("Skin CF3 source contract", () => {
  it("uses the extracted common palette and final status tokens in both themes", () => {
    expect(LIGHT).toMatchObject({ ...SKIN_LIGHT, ...SKIN_STATUS });
    expect(DARK).toMatchObject({ ...SKIN_DARK, ...SKIN_STATUS });
  });

  it("retains the source dimensions and responsive compact spacing", () => {
    expect(SKIN_LAYOUT).toEqual({
      sidebar: "216px",
      collapsed: "60px",
      tablet: "108px",
      filterDock: "244px",
      gutter: "16px",
      gap: "8px",
      card: "12px",
      section: "16px",
    });
    expect(APP_CSS).toContain("--side-w:216px");
    expect(APP_CSS).toContain("--side-w:60px");
    expect(APP_CSS).toContain("--side-w:108px");
    expect(APP_CSS).toContain("grid-template-columns:244px minmax(0,1fr)");
  });
});
