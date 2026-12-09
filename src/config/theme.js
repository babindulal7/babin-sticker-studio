import { FONT_FACE_CSS, FONT_FAMILY } from "./fonts.js";

// Colours for the app screens. Printed stickers use their own fixed colours.
const LIGHT = {
  bg: "#E9EBED", "bg-subtle": "#F0F1F3", card: "#F5F6F7", surface: "#F1F2F4", surface2: "#ECEEF0",
  control: "#E2E5E8", control2: "#D7DBDF", canvas: "#E6E8EB", dot: "#C9CDD2",
  border: "#D0D4D9", "border-hover": "#AEB5BD", text: "#20262D", muted: "#59636E", disabled: "#939BA3",
  wash: "rgba(0,0,0,0.05)", red: "#C8141B", "red-dim": "#8B0F13", accent: "#C81E30", orange: "#B45F06",
  yellow: "#8A6100", gray: "#5C636E", green: "#137A41", cyan: "#0B7285", blue: "#1C62C4", purple: "#6D3FD1",
  "tint-green": "#E6F4EB", "tint-blue": "#E7F0FC", "tint-red": "#FCEAEB", "tint-amber": "#FDF3DC",
};
const DARK = {
  bg: "#0F0F0F", "bg-subtle": "#141414", card: "#111111", surface: "#141414", surface2: "#181818",
  control: "#202020", control2: "#2A2A2A", canvas: "#080808", dot: "#1E1E1E",
  border: "#262626", "border-hover": "#383838", text: "#F4F4F2", muted: "#9A9AA1", disabled: "#555555",
  wash: "rgba(255,255,255,0.07)", red: "#D71920", "red-dim": "#8B0F13", accent: "#E23142", orange: "#F28C28",
  yellow: "#F5C542", gray: "#8A8F98", green: "#32D074", cyan: "#24C7DB", blue: "#4C94F5", purple: "#9D75F8",
  "tint-green": "#16261B", "tint-blue": "#17222F", "tint-red": "#2B1618", "tint-amber": "#2A1D0B",
};

const vars = (set) => Object.entries(set).map(([k, v]) => `--${k}:${v};`).join("");

export const APP_CSS = `${FONT_FACE_CSS}
:root{color-scheme:light;${vars(LIGHT)}}
:root[data-theme="dark"]{color-scheme:dark;${vars(DARK)}}
html,body,#root{margin:0;height:100%}
body{background:var(--bg);color:var(--text);font-family:${FONT_FAMILY};-webkit-font-smoothing:antialiased}
button,input,select,textarea,kbd{font-family:inherit}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
button:disabled{opacity:.55;cursor:not-allowed}
.library-batch-layout{display:grid;grid-template-columns:minmax(260px,320px) minmax(0,1fr);flex:1;min-height:0;overflow:hidden}.library-batch-panel{background:var(--surface);border-right:1px solid var(--border);min-height:0;overflow:auto;padding:12px;box-sizing:border-box}.library-list-content{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}.library-batch-panel input[type=number]{width:64px;max-width:100%;box-sizing:border-box}.library-batch-panel button{min-height:36px}.library-batch-panel select{max-width:100%}.library-batch-panel input,.library-batch-panel select{background:var(--control);color:var(--text);border:1px solid var(--border);border-radius:4px;padding:5px}@media(max-width:640px){.library-batch-layout{grid-template-columns:1fr;grid-template-rows:minmax(100px,48%) minmax(0,1fr)}.library-batch-panel{border-right:0;border-bottom:1px solid var(--border)}}
.studio-workspace{flex:1;min-height:0;min-width:0;display:grid;grid-template-columns:minmax(290px,360px) minmax(0,1fr);grid-template-areas:"controls preview";overflow:hidden;background:var(--bg)}
.studio-controls{grid-area:controls;min-width:0;min-height:0;display:flex;flex-direction:column;border-right:1px solid var(--border);background:var(--surface);overflow:hidden}
.studio-controls-scroll{flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-gutter:stable}
.studio-section{padding:12px 14px;border-bottom:1px solid var(--border);min-width:0}
.studio-section-title{font-size:11px;font-weight:750;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 10px}
.studio-action-bar{flex-shrink:0;padding:12px 14px;border-top:1px solid var(--border);background:var(--surface);padding-bottom:max(12px,env(safe-area-inset-bottom))}
.studio-preview{grid-area:preview;min-width:0;min-height:0;background:var(--canvas);display:flex;flex-direction:column;overflow:hidden}
.studio-preview-head{padding:12px 18px;border-bottom:1px solid var(--border);font-size:12px;font-weight:650;color:var(--muted);background:var(--surface);display:flex;justify-content:space-between;gap:8px}
.studio-preview-scroll{min-width:0;min-height:0;flex:1;overflow:auto;padding:22px;display:flex;align-items:safe center;justify-content:safe center}
.studio-pan-canvas{cursor:grab;user-select:none;overscroll-behavior:contain}.studio-pan-canvas[data-panning=true]{cursor:grabbing}.studio-pan-canvas:focus-visible{outline:2px solid var(--blue);outline-offset:-3px}.studio-preview-hint{font-size:11px;color:var(--muted);margin:6px 0 0;line-height:1.35;flex-basis:100%}
.studio-size-grid{display:grid!important;grid-template-columns:minmax(0,1fr);gap:6px!important}
.studio-size-grid>button{white-space:normal!important;text-align:left;min-height:36px}
.studio-size-grid>select{width:100%;min-height:36px}
.studio-controls select,.studio-controls input:not([type=checkbox]):not([type=range]){max-width:100%;box-sizing:border-box}
.studio-controls button,.studio-controls summary{max-width:100%}
.studio-controls summary{cursor:pointer;line-height:1.4}
.studio-control-group{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.studio-header{display:flex;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:8px;flex-shrink:0;background:var(--surface);border-bottom:1px solid var(--border);padding:8px 12px;min-width:0}
.studio-header nav{min-width:0;display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.studio-header nav button{min-height:36px}
.studio-global-tools{display:flex;align-items:center;gap:6px;flex-shrink:0;margin-left:auto}
.studio-production{display:grid;grid-template-columns:200px minmax(0,1fr);grid-template-areas:"tools content";flex:1;min-height:0;min-width:0;overflow:hidden}
.studio-production-nav{grid-area:tools;border-right:1px solid var(--border);background:var(--surface);padding:14px;overflow:auto;display:flex;flex-direction:column;gap:8px}
.studio-production-nav button,.studio-production-content button:not([aria-label^="Layout "]){border:1px solid var(--border);border-radius:6px;background:var(--control);color:var(--text)}
.studio-production-nav button[aria-pressed=true]{border-color:var(--red);color:var(--red);background:var(--tint-red)}
.studio-production-content{grid-area:content;min-width:0;overflow:auto;padding:16px}
.studio-production-content input:not([type=checkbox]):not([type=file]),.studio-production-content select,.studio-production-content textarea{background:var(--control);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px}
.studio-draft-split{display:grid;grid-template-columns:minmax(240px,320px) minmax(0,1fr);grid-template-areas:"controls art";gap:16px}.studio-draft-split>div:first-child{grid-area:controls}.studio-draft-split>div:last-child{grid-area:art}
@media(min-width:641px) and (max-width:1000px){.studio-workspace{grid-template-columns:minmax(270px,42%) minmax(0,1fr)}.studio-preview-scroll{padding:12px}.studio-draft-split{grid-template-columns:1fr;grid-template-areas:"art" "controls"}}
@media(max-width:640px){.studio-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(88px,24%) minmax(0,1fr);grid-template-areas:"preview" "controls"}.studio-controls{border-right:0;border-top:1px solid var(--border)}.studio-preview-head{padding:5px 10px;font-size:11px}.studio-preview-scroll{padding:6px}.studio-section{padding:10px 12px}.studio-action-bar{padding:8px 12px}.studio-header{padding:5px 8px;gap:4px}.studio-header nav{order:2;width:100%;justify-content:space-between;gap:2px}.studio-header nav button{min-height:36px}.studio-global-tools{gap:4px}.studio-production{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);grid-template-areas:"tools" "content"}.studio-production-nav{border-right:0;border-bottom:1px solid var(--border);padding:8px;flex-direction:row;flex-wrap:wrap;gap:4px}.studio-production-content{padding:10px}.studio-draft-split{grid-template-columns:1fr;grid-template-areas:"art" "controls"}.studio-size-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

/** Explicit saved choice wins; new profiles start light grey. */
export function initialAppTheme(saved) {
  if (saved === "light" || saved === "dark") return saved;
  return "light";
}
