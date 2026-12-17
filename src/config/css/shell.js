// App shell: sidebar, rail, bottom bar, header (DESIGN_PLAN B4). The shell writes data-nav="full|rail|bar" on .app
// (see src/config/breakpoints.js) and this CSS keys off that attribute only.
import { SKIN_LAYOUT } from "../skinReference.js";

export const SHELL_CSS = `
.app{--side-w:${SKIN_LAYOUT.sidebar};box-sizing:border-box;display:grid;grid-template-columns:var(--side-w) minmax(0,1fr);grid-template-rows:minmax(0,1fr);height:100dvh;padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);overflow:auto;background:var(--canvas);color:var(--text)}
.app[data-nav="rail"]{--side-w:${SKIN_LAYOUT.tablet}}
.app[data-nav="bar"]{--side-w:0px;--tabbar-h:58px;--header-h:56px;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto}
.app[data-density="floor"]{--hit:48px}

/* ----- sidebar (full) ----- */
.app-side{display:flex;flex-direction:column;min-width:0;min-height:0;border-right:1px solid var(--border);background:var(--surface)}
.app-brand{display:flex;align-items:center;gap:10px;flex-shrink:0;height:var(--header-h);padding:0 16px;border:0;border-bottom:1px solid var(--border);background:none;color:var(--text);text-align:left;cursor:pointer}
.app-logo{display:block;height:32px;width:auto;max-width:100%;mix-blend-mode:multiply}
:root[data-theme="dark"] .app-logo:not(.app-logo--custom){filter:invert(1);mix-blend-mode:screen}
.app-logo--custom{mix-blend-mode:normal}
.app-brand-word{padding-left:10px;border-left:1px solid var(--border);color:var(--text-2);font-size:13px;font-weight:600;white-space:nowrap}
.app-nav{display:flex;flex:1;flex-direction:column;gap:2px;min-height:0;padding:8px;overflow-y:auto}
.app-nav-item{position:relative;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:var(--hit);padding:0 12px;border:0;border-radius:var(--r-md);background:transparent;color:var(--text-2);font-family:inherit;font-size:15px;font-weight:500;text-align:left;cursor:pointer;transition:background-color .12s ease,color .12s ease}
.app-nav-item svg{flex-shrink:0}
.app-nav-item[aria-current="page"]{background:var(--nav-active);color:var(--text);font-weight:600;box-shadow:inset 3px 0 0 var(--text)}
@media (hover:hover) and (pointer:fine){.app-nav-item:not([aria-current="page"]):hover{background:var(--surface-2);color:var(--text)}}
.app-nav-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.app-nav-item--child{width:calc(100% - 20px);margin-left:20px;font-size:14px}
.app-nav-count{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;margin-left:auto;padding:0 6px;border-radius:var(--r-full);background:var(--surface-3);color:var(--text);font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}
.app-nav-count[data-tone="brand"]{background:var(--red);color:var(--on-accent)}
.app-nav-more{display:none}
.app-side-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0;padding:8px;border-top:1px solid var(--border);font-size:12px;color:var(--text-2)}
.app-side-toggle{display:flex;align-items:center;gap:10px;flex:1 1 auto;box-sizing:border-box;min-width:0;min-height:var(--hit);padding:0 12px;border:0;border-radius:var(--r-md);background:transparent;color:var(--text-2);font-family:inherit;font-size:14px;font-weight:500;white-space:nowrap;cursor:pointer;transition:background-color .12s ease,color .12s ease}
.app-side-toggle svg{flex-shrink:0}
.app-side-toggle:focus-visible{outline:2px solid var(--link);outline-offset:2px}
@media (hover:hover) and (pointer:fine){.app-side-toggle:hover{background:var(--surface-2);color:var(--text)}}

/* ----- rail (tablet, or desktop collapsed) ----- */
.app[data-nav="rail"] .app-brand{justify-content:center;padding:0 6px}
.app[data-nav="rail"] .app-brand-word{display:none}
.app[data-nav="rail"] .app-logo{max-width:56px;height:auto;max-height:36px}
.app[data-nav="rail"] .app-nav{padding:8px 6px}
.app[data-nav="rail"] .app-nav-item,.app[data-nav="rail"] .app-nav-item--child{flex-direction:column;justify-content:center;gap:4px;width:100%;min-height:60px;margin-left:0;padding:6px 2px;font-size:12px;text-align:center}
.app[data-nav="rail"] .app-nav-label{max-width:100%;overflow:visible;white-space:normal;line-height:1.15}
.app[data-nav="rail"] .app-nav-count{position:absolute;top:4px;right:8px;margin:0}
.app[data-nav="rail"] .app-side-foot{justify-content:center;padding:8px 6px}
.app[data-nav="rail"] .app-side-toggle{flex:0 0 auto;justify-content:center;width:100%;padding:0}
.app[data-nav="rail"] .app-side-foot-text{display:none}

/* Skin desktop collapsed rail; labels remain in accessible names and tooltips. */
.app[data-nav="rail"][data-desktop-collapsed="true"]{--side-w:${SKIN_LAYOUT.collapsed}}
.app[data-desktop-collapsed="true"] .app-nav{padding:8px 7px}
.app[data-desktop-collapsed="true"] .app-nav-item,.app[data-desktop-collapsed="true"] .app-nav-item--child{min-height:44px;flex-direction:row;gap:0;padding:0;justify-content:center}
.app[data-desktop-collapsed="true"] .app-nav-label{display:none}
.app[data-desktop-collapsed="true"] .app-nav-count{top:1px;right:1px;min-width:16px;height:16px;font-size:10px;padding:0 3px}
.app-nav-toggle{margin:8px;flex-shrink:0;align-self:center}
.app[data-desktop-collapsed="true"] .app-nav-toggle{margin:8px 0}
.app[data-nav="full"] .app-nav-item[aria-current="page"],.app[data-desktop-collapsed="true"] .app-nav-item[aria-current="page"]{box-shadow:none}
.app[data-nav="full"] .app-nav-item[aria-current="page"]::before,.app[data-desktop-collapsed="true"] .app-nav-item[aria-current="page"]::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:2px;background:var(--text)}

/* ----- bottom bar (phone) ----- */
.app[data-nav="bar"] .app-side{grid-row:2;grid-column:1;flex-direction:row;min-height:var(--tabbar-h);padding-bottom:env(safe-area-inset-bottom);border-right:0;border-top:1px solid var(--border)}
.app[data-nav="bar"] .app-body{grid-row:1;grid-column:1}
.app[data-nav="bar"] .app-brand,.app[data-nav="bar"] .app-side-foot{display:none}
.app[data-nav="bar"] .app-nav{flex-direction:row;justify-content:space-around;gap:0;padding:0 4px;overflow:visible}
.app[data-nav="bar"] .app-nav-item,.app[data-nav="bar"] .app-nav-more{flex:1 1 0;flex-direction:column;justify-content:center;gap:2px;width:auto;min-width:44px;min-height:var(--tabbar-h);margin:0;padding:4px 2px;border-radius:0;font-size:12px;font-weight:500;text-align:center}
.app[data-nav="bar"] .app-nav-more{display:flex;align-items:center;border:0;background:transparent;color:var(--text-2);font-family:inherit;cursor:pointer}
.app[data-nav="bar"] .app-nav-item[data-bar="hide"]{display:none}
.app[data-nav="bar"] .app-nav-item[aria-current="page"],.app[data-nav="bar"] .app-nav-more[data-current="true"]{background:transparent;box-shadow:inset 0 3px 0 var(--text);color:var(--text);font-weight:600}
.app[data-nav="bar"] .app-nav-label{max-width:100%}
.app[data-nav="bar"] .app-nav-count{position:absolute;top:4px;left:calc(50% + 6px);margin:0}

/* Structural boxes provide a scroll fallback at small heights/zoom; nested view scrollports remain primary. */
/* ----- header + main ----- */
.app-body{display:flex;flex-direction:column;min-width:0;min-height:0}
.app-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-shrink:0;height:var(--header-h);padding:0 24px;border-bottom:1px solid var(--border);background:var(--surface)}
.app-titles{min-width:0}
.app-title{margin:0;overflow:hidden;font-size:22px;font-weight:600;line-height:1.2;text-overflow:ellipsis;white-space:nowrap}
.app-subtitle{margin:2px 0 0;overflow:hidden;color:var(--text-2);font-size:13px;line-height:1.3;text-overflow:ellipsis;white-space:nowrap}
.app-tools{display:flex;align-items:center;flex-shrink:0;gap:8px}
.app-quickscan{gap:8px}
.app[data-nav="full"] .app-quickscan{min-width:220px;justify-content:flex-start;border-color:var(--input-line);background:var(--surface);color:var(--text-2);font-weight:500}
.app[data-nav="full"] .app-quickscan .ui-kbd{margin-left:auto}
.app[data-nav="rail"] .app-quickscan .ui-kbd{display:none}
.app[data-nav="bar"] .app-quickscan{width:var(--hit);padding:0}
.app[data-nav="bar"] .app-quickscan-label,.app[data-nav="bar"] .app-quickscan .ui-kbd,.app[data-nav="bar"] .app-save{display:none}
.app[data-nav="bar"] .app-header{padding:0 12px}
.app[data-nav="bar"] .app-title{font-size:18px}
.app[data-nav="bar"] .app-subtitle{display:none}
.app-main{position:relative;display:flex;flex:1;min-width:0;min-height:0;overflow:auto;outline:none}
.app-banner{flex-shrink:0;padding:12px 24px 0}
.app[data-nav="bar"] .app-banner{padding:8px 12px 0}

/* Skin compact refinement: desktop gutters and hierarchy only. Keep navigation widths,
   touch targets, tablet/phone modes, and all output geometry unchanged. */
@media (min-width:1280px) and (pointer:fine){
.app[data-nav="full"] .app-header,.app[data-nav="rail"] .app-header{gap:${SKIN_LAYOUT.gap};padding-inline:${SKIN_LAYOUT.gutter}}
.app[data-nav="full"] .app-title,.app[data-nav="rail"] .app-title{font-size:20px}
.app[data-nav="full"] .app-nav-item{gap:${SKIN_LAYOUT.gap};font-size:15px}
.app[data-nav="full"] .app-banner,.app[data-nav="rail"] .app-banner{padding-inline:${SKIN_LAYOUT.gutter}}
}

/* ----- More sheet (phone) ----- */
.app-more-list{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}
.app-more-item{box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:0 12px;border:1px solid transparent;border-radius:var(--r-md);background:transparent;color:var(--text);font-family:inherit;font-size:16px;font-weight:500;text-align:left;cursor:pointer}
.app-more-item>svg:last-child{margin-left:auto;color:var(--text-2)}
.app-more-label{min-width:0}
.app-more-item[aria-current="page"]{border-color:var(--text);background:var(--nav-active);font-weight:600}
@media (hover:hover) and (pointer:fine){.app-more-item:not([aria-current="page"]):hover{background:var(--surface-2)}}

/* ----- load error screen (replaces the app when saved data cannot be read) ----- */
.app-loaderror{display:flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:100dvh;padding:24px;background:var(--canvas);color:var(--text)}
.app-loaderror-card{display:flex;flex-direction:column;align-items:stretch;gap:16px;width:100%;max-width:520px}
.app-loaderror-title{margin:0;font-size:22px;font-weight:600;line-height:1.25}
`;
