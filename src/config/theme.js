import { FONT_FACE_CSS, FONT_FAMILY } from "./fonts.js";
import { BASE_CSS } from "./css/base.js";
import { COMPONENT_CSS } from "./css/components.js";
import { SHELL_CSS } from "./css/shell.js";
import { WORKSPACE_CSS } from "./css/workspace.js";
import { LIBRARY_CSS } from "./css/library.js";
import { DESIGNER_CSS } from "./css/designer.js";
import { PRINT_CSS } from "./css/print.js";
import { IMPORT_CSS } from "./css/import.js";
import { PRODUCTION_CSS } from "./css/production.js";

// Colours for the app screens (Skin tokens, see DESIGN_PLAN section A1). Printed stickers use their own
// fixed colours in tokens.js (STICKER_COLOURS); never reuse these for artwork.

// Solid status fills are identical in both themes (Skin RC2 final override, <style id="br-uxmB1c">).
const STATUS_SOLID = {
  "st-gray-bg": "#64748B",
  "st-gray-text": "#FFFFFF",
  "st-blue-bg": "#2563EB",
  "st-blue-text": "#FFFFFF",
  "st-yellow-bg": "#FACC15",
  "st-yellow-text": "#18181B",
  "st-orange-bg": "#D97706",
  "st-orange-text": "#18181B",
  "st-green-bg": "#15803D",
  "st-green-text": "#FFFFFF",
  "st-red-bg": "#DC2626",
  "st-red-text": "#FFFFFF",
};

export const LIGHT = {
  canvas: "#F7F7F8",
  "preview-bg": "#E6E8EB",
  surface: "#FFFFFF",
  "surface-2": "#F1F2F4",
  "surface-3": "#E6E8EC",
  border: "#D8DBE0",
  "border-hover": "#AEB5BD",
  "input-line": "#7D8591",
  text: "#17191D",
  "text-2": "#545C67",
  disabled: "#7A828C",
  "btn-bg": "#181A1F",
  "btn-bg-hover": "#2A2D34",
  "btn-text": "#FFFFFF",
  link: "#2456D6",
  "nav-active": "#F1F2F4",
  "card-shadow": "0 1px 2px rgba(0,0,0,.05)",
  "shadow-pop": "0 12px 32px rgba(0,0,0,.18)",
  "shadow-sticker": "0 4px 16px rgba(0,0,0,.14)",
  backdrop: "rgba(0,0,0,.4)",
  wash: "rgba(23,25,29,.05)",
  "on-accent": "#FFFFFF",
  dot: "#C9CDD2",
  "paper-bg": "#FFFFFF",
  "paper-text": "#17191D",
  "paper-border": "#D8DBE0",
  ...STATUS_SOLID,
  "st-red-fg": "#B93232",
  "st-green-fg": "#17703D",
  "st-blue-fg": "#2456D6",
  "st-amber-fg": "#8A5A00",
  "st-orange-fg": "#A2500F",
  "tint-green": "#E6F4EB",
  "tint-blue": "#E7F0FC",
  "tint-red": "#FCEAEB",
  "tint-amber": "#FDF3DC",
  "tint-gray": "#F1F2F4",
  // Inline error text (form fields); the red that reads on the surface.
  "error-text": "#C8141B",
  // Brand and legacy hues (kept; see DESIGN_PLAN A1 for the allowed uses of --red)
  red: "#C8141B",
  "red-dim": "#8B0F13",
  accent: "#C81E30",
  yellow: "#8A6100",
  cyan: "#0B7285",
  purple: "#6D3FD1",
};

export const DARK = {
  canvas: "#090A0D",
  "preview-bg": "#0D0E11",
  surface: "#17191D",
  "surface-2": "#23262C",
  "surface-3": "#2E323A",
  border: "#3A4049",
  "border-hover": "#555D69",
  "input-line": "#858D99",
  text: "#F7F8FA",
  "text-2": "#B0B7C2",
  disabled: "#6B7280",
  "btn-bg": "#F3F4F6",
  "btn-bg-hover": "#FFFFFF",
  "btn-text": "#111215",
  link: "#8DB7FF",
  "nav-active": "#23262C",
  "card-shadow": "none",
  "shadow-pop": "0 12px 32px rgba(0,0,0,.55)",
  "shadow-sticker": "0 4px 16px rgba(0,0,0,.5)",
  backdrop: "rgba(0,0,0,.55)",
  wash: "rgba(255,255,255,.07)",
  "on-accent": "#FFFFFF",
  dot: "#23262C",
  "paper-bg": "#FFFFFF",
  "paper-text": "#17191D",
  "paper-border": "#D8DBE0",
  ...STATUS_SOLID,
  "st-red-fg": "#F08A8A",
  "st-green-fg": "#4FBF7F",
  "st-blue-fg": "#8DB7FF",
  "st-amber-fg": "#F5C542",
  "st-orange-fg": "#E8913F",
  "tint-green": "#16261B",
  "tint-blue": "#17222F",
  "tint-red": "#2B1618",
  "tint-amber": "#2A1D0B",
  "tint-gray": "#23262C",
  "error-text": "#F26B70",
  red: "#D71920",
  "red-dim": "#8B0F13",
  accent: "#E23142",
  yellow: "#F5C542",
  cyan: "#24C7DB",
  purple: "#9D75F8",
};

// Legacy names kept as aliases so every existing var(--x) and C.x keeps working while views migrate.
// Declared once on :root; they resolve against the active theme's values (same element, so the dark
// block below does not need to repeat them). Exported for tests/themeContrast.test.js.
export const LEGACY = {
  bg: "var(--canvas)",
  "bg-subtle": "var(--surface-2)",
  card: "var(--surface)",
  surface2: "var(--surface-2)",
  control: "var(--surface-2)",
  control2: "var(--surface-3)",
  muted: "var(--text-2)",
  blue: "var(--link)",
  gray: "var(--text-2)",
  green: "var(--st-green-fg)",
  orange: "var(--st-orange-fg)",
};

// --side-w is 0 outside the shell; .app sets 240px (full), 88px (rail) or 0 (bar) in css/shell.js.
const LAYOUT_TOKENS =
  "--hit:44px;--hit-floor:48px;--hit-primary:56px;" +
  "--r-xs:4px;--r-sm:6px;--r-md:8px;--r-lg:10px;--r-xl:12px;--r-full:999px;" +
  "--header-h:64px;--side-w:0px;--tabbar-h:0px;" +
  "--z-sticky:10;--z-bar:20;--z-drop:30;--z-drawer:40;--z-modal:50;--z-menu:60;--z-toast:100;" +
  `--font-ui:${FONT_FAMILY};`;

const vars = (set) =>
  Object.entries(set)
    .map(([k, v]) => `--${k}:${v};`)
    .join("");

const ROOT_CSS = `:root{color-scheme:light;${vars(LIGHT)}${vars(LEGACY)}${LAYOUT_TOKENS}}
:root[data-theme="dark"]{color-scheme:dark;${vars(DARK)}}
@media(max-height:800px) and (pointer:fine){:root{--header-h:56px}}
@media(prefers-contrast:more){:root:root{--border:var(--input-line)}}`;

// Desktop-only compact Skin spacing. Scope to visible app chrome; never apply to print media or artwork.
const SKIN_COMPACT_CSS = `
@media screen and (min-width:1280px) and (pointer:fine){
.app-main{--skin-gutter:16px;--skin-gap:8px}
.app-main .lib-head{padding-inline:var(--skin-gutter)}
.app-main .lib-scroll{padding:12px var(--skin-gutter) var(--skin-gutter)}
.app-main .lib-dock,.app-main .lib-alert{padding-inline:var(--skin-gutter)}
.app-main .lib-controls{gap:var(--skin-gap)}
.app-main .studio-preview-scroll{padding:var(--skin-gutter)}
.app-main .studio-controls .dsg-section{padding-block:12px}
.app-main .studio-controls .dsg-title{margin-bottom:var(--skin-gap)}
.app-main .studio-controls .prt-body,.app-main .studio-controls .prt-disclosure-body{padding-block:12px;gap:var(--skin-gap)}
.app-main .studio-production-content{padding:var(--skin-gutter)}
.app-main .imp-library,.app-main .imp-source-body{padding:12px;gap:var(--skin-gap)}
}
`;

export const APP_CSS = [
  FONT_FACE_CSS,
  ROOT_CSS,
  BASE_CSS,
  COMPONENT_CSS,
  SHELL_CSS,
  WORKSPACE_CSS,
  LIBRARY_CSS,
  DESIGNER_CSS,
  PRINT_CSS,
  IMPORT_CSS,
  PRODUCTION_CSS,
  SKIN_COMPACT_CSS,
].join("\n");

/** Explicit saved choice wins; new profiles start light grey (owner ruling, docs/LIGHT-GREY-WORKSPACE.md). */
export function initialAppTheme(saved) {
  if (saved === "light" || saved === "dark") return saved;
  return "light";
}
