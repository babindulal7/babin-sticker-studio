import { FONT_FACE_CSS, FONT_FAMILY } from "./fonts.js";

// Colours for the app screens. Printed stickers use their own fixed colours.
const LIGHT = {
  bg: "#E9EBED",
  "bg-subtle": "#F0F1F3",
  card: "#F5F6F7",
  surface: "#F1F2F4",
  surface2: "#ECEEF0",
  control: "#E2E5E8",
  control2: "#D7DBDF",
  canvas: "#E6E8EB",
  dot: "#C9CDD2",
  border: "#D0D4D9",
  "border-hover": "#AEB5BD",
  text: "#20262D",
  muted: "#59636E",
  disabled: "#939BA3",
  wash: "rgba(0,0,0,0.05)",
  red: "#C8141B",
  "red-dim": "#8B0F13",
  accent: "#C81E30",
  orange: "#9A4F00",
  "error-text": "#C8141B",
  yellow: "#8A6100",
  gray: "#5C636E",
  green: "#137A41",
  cyan: "#0B7285",
  blue: "#1C62C4",
  purple: "#6D3FD1",
  "tint-green": "#E6F4EB",
  "tint-blue": "#E7F0FC",
  "tint-red": "#FCEAEB",
  "tint-amber": "#FDF3DC",
};
const DARK = {
  bg: "#0F0F0F",
  "bg-subtle": "#141414",
  card: "#111111",
  surface: "#141414",
  surface2: "#181818",
  control: "#202020",
  control2: "#2A2A2A",
  canvas: "#080808",
  dot: "#1E1E1E",
  border: "#262626",
  "border-hover": "#383838",
  text: "#F4F4F2",
  muted: "#9A9AA1",
  disabled: "#555555",
  wash: "rgba(255,255,255,0.07)",
  red: "#D71920",
  "red-dim": "#8B0F13",
  accent: "#E23142",
  orange: "#F28C28",
  "error-text": "#F26B70",
  yellow: "#F5C542",
  gray: "#8A8F98",
  green: "#32D074",
  cyan: "#24C7DB",
  blue: "#4C94F5",
  purple: "#9D75F8",
  "tint-green": "#16261B",
  "tint-blue": "#17222F",
  "tint-red": "#2B1618",
  "tint-amber": "#2A1D0B",
};

const vars = (set) =>
  Object.entries(set)
    .map(([k, v]) => `--${k}:${v};`)
    .join("");

export const APP_CSS = `${FONT_FACE_CSS}
:root{color-scheme:light;${vars(LIGHT)}}
:root[data-theme="dark"]{color-scheme:dark;${vars(DARK)}}
html,body,#root{margin:0;height:100%}
body{background:var(--bg);color:var(--text);font-family:${FONT_FAMILY};-webkit-font-smoothing:antialiased}
button,input,select,textarea,kbd{font-family:inherit}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
button:disabled{opacity:.55;cursor:not-allowed}
.library-batch-layout{display:grid;grid-template-columns:minmax(260px,320px) minmax(0,1fr);flex:1;min-height:0;overflow:hidden}.library-batch-panel{background:var(--surface);border-right:1px solid var(--border);min-height:0;overflow:auto;padding:12px;box-sizing:border-box}.library-list-content{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}.library-batch-panel input[type=number]{width:64px;max-width:100%;box-sizing:border-box}.library-batch-panel button{min-height:36px}.library-batch-panel select{max-width:100%}.library-batch-panel input,.library-batch-panel select{background:var(--control);color:var(--text);border:1px solid var(--border);border-radius:4px;padding:5px}@media(max-width:640px){.library-batch-layout{grid-template-columns:1fr;grid-template-rows:minmax(100px,48%) minmax(0,1fr)}.library-batch-panel{border-right:0;border-bottom:1px solid var(--border)}}
.studio-workspace{flex:1;min-height:0;min-width:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(290px,360px);grid-template-areas:"preview controls";overflow:hidden;background:var(--bg)}
.studio-controls{grid-area:controls;min-width:0;min-height:0;display:flex;flex-direction:column;border-left:1px solid var(--border);background:var(--surface);overflow:hidden}
:focus:not(:focus-visible){outline:none}
:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.skip-link{position:absolute;top:-100%;left:16px;padding:12px 16px;background:var(--red);color:#FFFFFF;font-weight:700;border-radius:6px;z-index:10000;text-decoration:none;transition:top .2s}
.skip-link:focus{top:16px}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.theme-choice:focus-within{outline:2px solid var(--blue);outline-offset:2px}
.library-inline-field:hover{border-color:var(--border)!important}
.library-inline-field:focus{border-color:var(--blue)!important;background:var(--control)!important;outline:none}
.library-size-chip{padding:2px 6px;border-radius:4px;border:1px solid var(--border);background:transparent;color:var(--muted);font-size:10px;font-weight:600;line-height:1.4;white-space:nowrap}
.library-size-chosen,.library-size-chip[aria-pressed=true]{background:var(--red);border-color:var(--red);color:#FFFFFF}
.library-size-chip:disabled{cursor:default}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes fadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes toastIn{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:none}}
@keyframes overlayIn{from{opacity:0}to{opacity:1}}
@keyframes dialogIn{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}
::selection{background:var(--blue);color:#FFFFFF}
*{scrollbar-width:thin;scrollbar-color:var(--border-hover) transparent}
button:not(:disabled){cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease,filter .15s ease,transform .08s ease,box-shadow .15s ease}
button:not(:disabled):hover{filter:brightness(1.06)}
button:not(:disabled):active{transform:translateY(1px) scale(.985)}
.ui-btn-ghost:not(:disabled):hover{background:var(--wash)!important;filter:none}
.ui-btn-secondary:not(:disabled):hover{background:var(--control)!important;border-color:var(--border-hover)!important;filter:none}
.studio-header nav button:not(:disabled):not([aria-current=page]):hover{background:var(--wash)!important;color:var(--text)!important;filter:none}
.studio-global-tools button{min-height:32px}
.studio-global-tools button:not(:disabled):hover{background:var(--wash)!important;border-color:var(--border-hover)!important;filter:none}
.studio-header>button:not(:disabled):hover{filter:none}
.ui-modal-overlay{animation:overlayIn .15s ease}
.ui-modal{animation:dialogIn .18s ease}
.app-toast-region{position:fixed;left:24px;bottom:24px;z-index:99999;display:flex;flex-direction:column;gap:10px;pointer-events:none;max-width:calc(100vw - 48px)}
.app-toast{pointer-events:auto;display:flex;align-items:flex-start;gap:10px;min-width:260px;max-width:420px;padding:12px 12px 12px 16px;border:1px solid;border-radius:8px;font-size:13px;font-weight:600;line-height:1.5;box-shadow:0 10px 30px rgba(0,0,0,.3);animation:toastIn .25s ease}
.app-toast-success{background:var(--tint-green);border-color:var(--green);color:var(--text)}
.app-toast-info{background:var(--surface);border-color:var(--border);color:var(--text)}
.app-toast-error{background:var(--red);border-color:var(--red-dim);color:#FFFFFF}
.app-toast-icon{flex-shrink:0;margin-top:1px}
.app-toast-text{flex:1;min-width:0;overflow-wrap:anywhere}
.app-toast-close{flex-shrink:0;display:flex;align-items:center;justify-content:center;min-width:32px;min-height:32px;padding:2px;border:none;border-radius:4px;background:transparent;color:inherit;opacity:.75}
.app-toast-close:hover{opacity:1;background:rgba(0,0,0,.12)!important}
@media(max-width:640px){.studio-global-tools button{min-height:36px}.app-toast-close{min-width:36px;min-height:36px}.app-toast-region{left:12px;right:12px;bottom:12px;max-width:none}.app-toast{min-width:0;max-width:none}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
.studio-controls-scroll{flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-gutter:stable}
.studio-section{padding:12px 14px;border-bottom:1px solid var(--border);min-width:0}
.studio-section-title{font-size:11px;font-weight:750;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 10px}
.studio-action-bar{flex-shrink:0;padding:12px 14px;border-top:1px solid var(--border);background:var(--surface);padding-bottom:max(12px,env(safe-area-inset-bottom))}
.studio-preview{grid-area:preview;min-width:0;min-height:0;background:var(--canvas);display:flex;flex-direction:column;overflow:hidden}
.studio-preview-head{padding:12px 18px;border-bottom:1px solid var(--border);font-size:12px;font-weight:650;color:var(--muted);background:var(--surface);display:flex;justify-content:space-between;gap:8px}[data-shortened=true]{outline:2px solid var(--red);outline-offset:-2px}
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
.studio-production{display:grid;grid-template-columns:minmax(0,1fr) 200px;grid-template-areas:"content tools";flex:1;min-height:0;min-width:0;overflow:hidden}
.studio-production-nav{grid-area:tools;border-left:1px solid var(--border);background:var(--surface);padding:14px;overflow:auto;display:flex;flex-direction:column;gap:8px}
.studio-production-nav button,.studio-production-content button:not([aria-label^="Layout "]){border:1px solid var(--border);border-radius:6px;background:var(--control);color:var(--text)}
.studio-production-nav button[aria-pressed=true]{border-color:var(--red);color:var(--red);background:var(--tint-red)}
.studio-production-content{grid-area:content;min-width:0;overflow:auto;padding:16px}
.studio-production-content input:not([type=checkbox]):not([type=file]),.studio-production-content select,.studio-production-content textarea{background:var(--control);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px}
.studio-draft-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(240px,320px);grid-template-areas:"art controls";gap:16px}.studio-draft-split>div:first-child{grid-area:controls}.studio-draft-split>div:last-child{grid-area:art}
@media(min-width:641px) and (max-width:1000px){.studio-workspace{grid-template-columns:minmax(0,1fr) minmax(270px,42%)}.studio-preview-scroll{padding:12px}.studio-draft-split{grid-template-columns:1fr;grid-template-areas:"art" "controls"}}
@media(max-width:640px){.studio-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(88px,24%) minmax(0,1fr);grid-template-areas:"preview" "controls"}.studio-controls{border-left:0;border-top:1px solid var(--border)}.studio-preview-head{padding:5px 10px;font-size:11px}.studio-preview-scroll{padding:6px}.studio-section{padding:10px 12px}.studio-action-bar{padding:8px 12px}.studio-header{padding:5px 8px;gap:4px}.studio-header nav{order:2;width:100%;justify-content:space-between;gap:2px}.studio-header nav button{min-height:36px}.studio-global-tools{gap:4px}.studio-production{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);grid-template-areas:"tools" "content"}.studio-production-nav{border-left:0;border-bottom:1px solid var(--border);padding:8px;flex-direction:row;flex-wrap:wrap;gap:4px}.studio-production-content{padding:10px}.studio-draft-split{grid-template-columns:1fr;grid-template-areas:"art" "controls"}.studio-size-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}

.studio-library{display:grid;grid-template-columns:minmax(210px,250px) minmax(0,1fr);flex:1;min-width:0;min-height:0;overflow:hidden;background:var(--bg)}
.studio-library[data-batch=true]{grid-template-columns:minmax(260px,320px) minmax(0,1fr)}
.studio-library-sidebar{display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden;border-right:1px solid var(--border);background:var(--surface)}
.studio-library-filters{min-height:0;overflow:auto;overscroll-behavior:contain;flex:1}
.studio-library-sidebar .library-batch-panel{border:0;flex:1}
.studio-filter-tools{display:grid!important;grid-template-columns:minmax(0,1fr);gap:6px!important}
.studio-filter-tools>div{min-width:0!important;max-width:none!important;width:100%}
.studio-filter-actions{display:grid!important;grid-template-columns:1fr 1fr;gap:6px!important}
.studio-filter-actions>button:last-child{grid-column:1/-1}
.studio-category-list{display:grid!important;grid-template-columns:1fr;gap:4px!important;overflow:visible!important}
.studio-category-list>button{white-space:normal!important;text-align:left;border-radius:5px!important;min-height:30px}
.studio-category-list>div{margin:8px 0 0!important;display:grid!important;gap:6px!important;min-width:0}
.studio-category-list select,.studio-category-list button{max-width:100%;white-space:normal!important}
.studio-library-selection{padding:10px 12px!important;display:grid!important;gap:8px!important}
.studio-library-selection>div:last-child{display:grid!important;grid-template-columns:minmax(0,1fr);gap:6px!important}
.studio-library-summary{padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--surface);border-bottom:1px solid var(--border);flex-shrink:0}
.studio-library-summary h1,.studio-import-title{margin:0;font-size:17px;font-weight:700;color:var(--text)}
.studio-library-table{overflow:auto;flex:1;min-height:0;min-width:0}
.studio-library-table table{min-width:650px}
.studio-library-table th,.studio-library-table td{padding:9px 10px!important}
.studio-settings-layout{display:grid;grid-template-columns:150px minmax(0,1fr);min-height:0;flex:1;overflow:hidden}
.studio-settings-tabs{display:flex;flex-direction:column;gap:5px;padding:12px 10px;background:var(--bg-subtle);border-right:1px solid var(--border);overflow:auto}
.studio-settings-tabs>button{width:100%;text-align:left;border:1px solid transparent!important;border-radius:6px;min-height:36px}
.studio-settings-tabs>button[aria-selected=true]{border-color:var(--border)!important;background:var(--control)!important;color:var(--text)!important}
.studio-settings-content{min-width:0;min-height:0;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:16px}
.studio-modal-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.studio-modal-grid input,.studio-modal-grid select{min-width:0;max-width:100%;box-sizing:border-box}
.studio-import-layout{display:grid;grid-template-columns:minmax(240px,320px) minmax(0,1fr);gap:16px;align-items:start;max-width:1120px;margin:0 auto}
.studio-import-methods{padding:12px;background:var(--surface);border:1px solid var(--border);border-radius:8px;min-width:0}
.studio-import-content{min-width:0;display:flex;flex-direction:column;gap:12px}
.studio-import-title{font-size:15px;margin-bottom:8px}
.studio-production-content h1{font-size:18px!important;margin:0 0 8px}
.studio-production-content h2{font-size:15px;margin:0 0 8px}
.studio-production-content p{font-size:12px;line-height:1.5}
.studio-header nav button[aria-current=page]{background:var(--control)!important;border-color:var(--border)!important}
.studio-header nav button>span:first-child{display:flex;align-items:center}
.studio-nav-label{font-size:12px;white-space:nowrap}
.studio-global-tools{margin-left:auto;flex-wrap:wrap}
.studio-library-toggle{display:none}
@media(max-width:900px) and (min-width:641px){.studio-library{grid-template-columns:205px minmax(0,1fr)}.studio-library[data-batch=true]{grid-template-columns:260px minmax(0,1fr)}.studio-import-layout{grid-template-columns:minmax(220px,38%) minmax(0,1fr)}}
@media(max-width:640px){.studio-library,.studio-library[data-batch=true]{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}.studio-library-sidebar{border-right:0;border-bottom:1px solid var(--border);max-height:44dvh}.studio-library-toggle{display:flex;justify-content:space-between;align-items:center;min-height:36px;padding:6px 12px;border:0;background:var(--control);color:var(--text);font-weight:650}.studio-library[data-filters=false][data-batch=false] .studio-library-filters{display:none}.studio-category-list{grid-template-columns:repeat(2,minmax(0,1fr))}.studio-category-list>div{grid-column:1/-1}.studio-library-summary{padding:8px 12px}.studio-settings-layout{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.studio-settings-tabs{flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid var(--border);padding:6px}.studio-settings-tabs>button{width:auto;flex:1;min-height:40px;text-align:center}.studio-settings-content{padding:12px}.studio-modal-grid{grid-template-columns:minmax(0,1fr)}.studio-import-layout{grid-template-columns:1fr;gap:10px}.studio-header nav button{flex:1;justify-content:center;flex-direction:column;gap:2px!important;padding:5px 3px!important;min-height:44px}.studio-nav-label{font-size:10px}.studio-header nav{flex-wrap:nowrap}.studio-global-tools{margin-left:auto}}
@media(max-width:360px){.studio-header nav{gap:0!important}.studio-header nav button{padding-left:1px!important;padding-right:1px!important}.studio-nav-label{font-size:9px}}
.studio-tool-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(200px,280px);gap:12px;align-items:start}.studio-tool-controls{order:2;min-width:0;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:12px;display:grid;gap:10px;font-size:12px}.studio-tool-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.studio-tool-result{min-width:0;background:var(--canvas);border:1px solid var(--border);border-radius:8px;padding:12px;overflow-wrap:anywhere}.studio-tool-result h3{font-size:13px;margin:0 0 8px}.studio-tool-controls fieldset{min-width:0;border:1px solid var(--border);border-radius:6px;margin:0;padding:6px}.studio-tool-controls input,.studio-tool-controls select,.studio-tool-controls textarea{min-width:0;max-width:100%;box-sizing:border-box}.studio-tool-placeholder{padding:24px 12px;border:1px dashed var(--border-hover);border-radius:6px;color:var(--muted);font-size:12px;text-align:center}.studio-tool-result img{max-width:100%}.studio-production-content{overflow-wrap:anywhere}.studio-production-nav button{white-space:normal}.studio-tool-controls label{line-height:1.45}
@media(max-width:1000px) and (min-width:641px){.studio-production{grid-template-columns:minmax(0,1fr) 155px}.studio-production-content{padding:10px}.studio-tool-split{grid-template-columns:1fr}.studio-draft-split{grid-template-areas:"art" "controls"}}
@media(max-width:640px){.studio-tool-split{grid-template-columns:1fr}.studio-draft-split{grid-template-areas:"art" "controls"}.studio-tool-controls,.studio-tool-result{padding:10px}.studio-production-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.studio-production-nav>strong{grid-column:1/-1}.studio-production-nav>button{font-size:11px;padding:6px!important;min-height:40px}}
`;

/** Explicit saved choice wins; new profiles start light grey. */
export function initialAppTheme(saved) {
  if (saved === "light" || saved === "dark") return saved;
  return "light";
}
