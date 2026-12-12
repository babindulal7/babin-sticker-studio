import { describe, it, expect } from "vitest";
import { fitZoom, clampZoom, previewShortcut, contentViewport } from "../src/utils/previewNavigation.js";
describe("preview navigation", () => {
  it("fits by both axes, respects chrome and zoom bounds", () => {
    expect(fitZoom({ width: 500, height: 400, baseWidth: 1000, baseHeight: 1000 })).toBeCloseTo(0.384);
    expect(fitZoom({ width: 500, height: 400, baseWidth: 1000, baseHeight: 1000, extraHeight: 100 })).toBeCloseTo(
      0.284
    );
    expect(fitZoom({ width: 0, height: 400, baseWidth: 1000, baseHeight: 1000 })).toBeNull();
    expect(clampZoom(10, 2)).toBe(2);
  });
  it("keeps browser zoom and text input keys untouched", () => {
    expect(previewShortcut({ key: "+", shiftKey: true })).toBe("in");
    expect(previewShortcut({ key: "+", ctrlKey: true })).toBeNull();
    expect(previewShortcut({ key: "f", target: { closest: () => ({}) } })).toBeNull();
    expect(previewShortcut({ key: "PageDown" })).toBe("next");
    expect(previewShortcut({ key: "f" })).toBe("fit");
  });
  it("excludes padding from the scroll viewport", () => {
    expect(
      contentViewport(
        { clientWidth: 300, clientHeight: 200 },
        { paddingLeft: "10px", paddingRight: "20px", paddingTop: "5px", paddingBottom: "5px" }
      )
    ).toEqual({ width: 270, height: 190 });
  });
});
