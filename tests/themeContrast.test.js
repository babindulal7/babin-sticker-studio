import { describe, it, expect } from "vitest";
import { LIGHT, DARK, LEGACY } from "../src/config/theme.js";
import { C } from "../src/config/tokens.js";

// WCAG 2.x contrast ratio between two #RRGGBB colours.
function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function luminance(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(h.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES = { light: LIGHT, dark: DARK };
const TONES = ["red", "green", "blue", "amber", "orange"];
// The soft chip background each foreground colour sits on (see .ui-status--* in components.js).
const TINT_FOR = { red: "tint-red", green: "tint-green", blue: "tint-blue", amber: "tint-amber", orange: "tint-amber" };

describe.each(Object.entries(THEMES))("%s theme contrast", (_name, t) => {
  const min = (fg, bg, floor) => expect(ratio(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(floor);

  it("body text is readable on every surface it sits on", () => {
    for (const bg of ["surface", "canvas", "surface-2"]) min("text", bg, 7);
    for (const bg of ["surface", "canvas", "surface-2", "surface-3"]) min("text-2", bg, 4.5);
    min("text", "preview-bg", 7);
    min("text-2", "preview-bg", 4.5);
  });

  it("links and the focus ring are readable", () => {
    min("link", "surface", 4.5);
    min("link", "canvas", 4.5);
    min("link", "tint-blue", 4.5);
  });

  it("status text is readable on the surface and on its own tint", () => {
    for (const tone of TONES) {
      min(`st-${tone}-fg`, "surface", 4.5);
      min(`st-${tone}-fg`, TINT_FOR[tone], 4.5);
    }
    min("st-red-fg", "surface-2", 4.5);
  });

  it("solid status fills carry readable text", () => {
    for (const tone of ["gray", "blue", "yellow", "orange", "green", "red"])
      min(`st-${tone}-text`, `st-${tone}-bg`, 4.5);
  });

  it("the primary button is readable at rest and on hover", () => {
    min("btn-text", "btn-bg", 7);
    min("btn-text", "btn-bg-hover", 4.5);
  });

  it("the brand badge text is readable", () => {
    min("on-accent", "red", 4.5);
  });

  it("form control edges meet the 3:1 non-text contrast", () => {
    min("input-line", "surface", 3);
  });

  it("disabled glyphs are still visible", () => {
    min("disabled", "surface", 3);
  });
});

describe("the light theme's input edge on the grey fill", () => {
  it("stays above 3:1 on surface-2", () => {
    expect(ratio(LIGHT["input-line"], LIGHT["surface-2"])).toBeGreaterThanOrEqual(3.2);
  });
});

describe("the token map in tokens.js", () => {
  // C.x is a "var(--name)" string; every name it points at must be defined, so a view can never read
  // an undefined colour (C.disabled once pointed at nothing).
  const defined = new Set([...Object.keys(LIGHT), ...Object.keys(LEGACY)]);

  it("only references variables the theme defines", () => {
    for (const [key, value] of Object.entries(C)) {
      const name = /^var\(--([a-z0-9-]+)\)$/.exec(value)?.[1];
      expect(name, `C.${key} = ${value}`).toBeTruthy();
      expect(defined.has(name), `C.${key} -> --${name}`).toBe(true);
    }
  });

  it("defines every theme variable in both themes", () => {
    expect(Object.keys(DARK).sort()).toEqual(Object.keys(LIGHT).sort());
  });
});
