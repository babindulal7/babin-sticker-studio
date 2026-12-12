// Production area CSS (.prod-*). Owner: the Production implementer (DESIGN_PLAN section D5).
// Selection state is ink, not red; aria-current is supported next to aria-pressed.
export const PRODUCTION_CSS = `
.studio-production{display:grid;flex:1;grid-template-columns:minmax(0,1fr) 220px;grid-template-areas:"content tools";min-width:0;min-height:0;overflow:hidden}
.studio-production-nav{grid-area:tools;display:flex;flex-direction:column;gap:4px;padding:12px;overflow:auto;border-left:1px solid var(--border);background:var(--surface)}
.studio-production-nav button[aria-pressed=true],.studio-production-nav button[aria-current=true]{border-color:var(--text);background:var(--nav-active);color:var(--text);font-weight:600}
.studio-production-content{grid-area:content;min-width:0;padding:24px;overflow:auto}
/* LEGACY implicit skin: the Production owner deletes these two rules last, after every control uses .ui-* */
.studio-production-nav button,.studio-production-content button:not([aria-label^="Layout "]){border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface-2);color:var(--text)}
.studio-production-content input:not([type=checkbox]):not([type=file]):not([type=radio]),.studio-production-content select,.studio-production-content textarea{padding:6px;border:1px solid var(--input-line);border-radius:var(--r-md);background:var(--surface);color:var(--text)}
.studio-draft-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(240px,320px);grid-template-areas:"art controls";gap:16px}
.studio-draft-split>div:first-child{grid-area:controls}
.studio-draft-split>div:last-child{grid-area:art}
@media(min-width:768px) and (max-width:1279px){.studio-draft-split{grid-template-columns:1fr;grid-template-areas:"art" "controls"}}
@media(max-width:767px){
.studio-production{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);grid-template-areas:"tools" "content"}
.studio-production-nav{flex-direction:row;gap:4px;padding:8px;overflow-x:auto;border-left:0;border-bottom:1px solid var(--border);scrollbar-width:none}
.studio-production-nav>strong{display:none}
.studio-production-nav button{flex:none;white-space:nowrap}
.studio-production-content{padding:12px}
.studio-draft-split{grid-template-columns:1fr;grid-template-areas:"art" "controls"}
}
.studio-production-content h1{margin:0 0 4px;font-size:22px;font-weight:600}
.studio-production-content h2{margin:0 0 6px;font-size:16px;font-weight:600}
`;
