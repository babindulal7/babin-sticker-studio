// Designer + Print shared grid (DESIGN_PLAN B5). All existing class names and data-testid hooks are kept.
export const WORKSPACE_CSS = `
.studio-workspace{display:grid;flex:1;grid-template-columns:minmax(0,1fr) clamp(340px,27vw,420px);grid-template-areas:"preview controls";min-width:0;min-height:0;overflow:auto;background:var(--canvas);transition:grid-template-columns .22s cubic-bezier(.22,1,.36,1)}
.studio-controls{grid-area:controls;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:auto;border-left:1px solid var(--border);background:var(--surface)}
.studio-controls-scroll{flex:1 1 0;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;padding-bottom:16px}
.studio-controls select,.studio-controls input:not([type=checkbox]):not([type=range]):not([type=radio]){max-width:100%;box-sizing:border-box}
.studio-controls button,.studio-controls summary{max-width:100%}
.studio-controls summary{cursor:pointer;line-height:1.4}
.studio-preview{grid-area:preview;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:auto;background:var(--preview-bg)}
.studio-preview-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:var(--hit);flex-shrink:0;padding:0 16px;border-bottom:1px solid var(--border);background:var(--surface);color:var(--text-2);font-size:13px;font-weight:600}
.studio-preview-scroll{display:flex;align-items:safe center;justify-content:safe center;flex:1;min-width:0;min-height:0;overflow:auto;scrollbar-gutter:stable;padding:20px}
.studio-workspace[data-controls="collapsed"]{grid-template-columns:minmax(0,1fr);grid-template-areas:"preview"}
.studio-workspace[data-controls="collapsed"]>.studio-controls{display:none}
.studio-workspace[data-controls="open"]>.studio-controls{animation:panelFadeIn .16s ease}
@keyframes panelFadeIn{from{opacity:0;transform:translateX(8px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.app,.lib,.studio-workspace,.ui-btn,.ui-chip,.ui-choice,.ui-choice::after,.ui-seg>button,.ui-tab,.ui-card,.app-nav-item,.studio-workspace[data-controls="open"]>.studio-controls{transition:none!important;animation:none!important}}
.studio-drawer-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.studio-drawer-toggle{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;min-height:var(--hit);min-width:var(--hit);padding:0 10px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);color:var(--text-2);font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}
.studio-drawer-toggle:focus-visible{outline:2px solid var(--link);outline-offset:2px}
@media (hover:hover) and (pointer:fine){.studio-drawer-toggle:hover{background:var(--surface-2);color:var(--text);border-color:var(--border-hover)}}
.studio-drawer-reopen{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;min-height:var(--hit);min-width:var(--hit);padding:0 12px;border:1px solid var(--input-line);border-radius:var(--r-full);background:var(--surface);color:var(--text);font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}
.studio-drawer-reopen:focus-visible{outline:2px solid var(--link);outline-offset:2px}
@media (hover:hover) and (pointer:fine){.studio-drawer-reopen:hover{background:var(--surface-2);border-color:var(--text)}}
.studio-preview--dots .studio-preview-scroll{background-image:radial-gradient(var(--dot) 1px,transparent 1px);background-size:16px 16px}
@media(min-width:768px) and (max-width:1279px){
.studio-workspace{grid-template-columns:minmax(0,1fr) minmax(300px,38%)}
.studio-preview-scroll{padding:16px}
}
@media(max-width:767px){
.studio-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(150px,30%) minmax(0,1fr);grid-template-areas:"preview" "controls"}
.studio-controls{border-left:0;border-top:1px solid var(--border)}
.studio-preview-head{min-height:36px;padding:0 12px;font-size:12px}
.studio-preview-scroll{padding:8px}
}

/* LEGACY-SHIM (phase 1b deletes this block when AppShell replaces the old header): the pre-shell top header. */
.studio-header{display:flex;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:8px;flex-shrink:0;background:var(--surface);border-bottom:1px solid var(--border);padding:8px 12px;min-width:0}
.studio-header nav{min-width:0;display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.studio-header nav button{min-height:var(--hit)}
.studio-global-tools{display:flex;align-items:center;gap:6px;flex-shrink:0;margin-left:auto}
.studio-global-tools button{min-height:var(--hit);min-width:var(--hit)}
@media (hover:hover) and (pointer:fine){
.studio-header nav button:not(:disabled):not([aria-current=page]):hover{background:var(--surface-2)!important;color:var(--text)!important;filter:none}
.studio-global-tools button:not(:disabled):hover{background:var(--surface-2)!important;border-color:var(--border-hover)!important;filter:none}
.studio-header>button:not(:disabled):hover{filter:none}
}
@media(max-width:767px){.studio-header{padding:5px 8px;gap:4px}.studio-header nav{order:2;width:100%;justify-content:space-between;gap:2px}.studio-global-tools{gap:4px}}
/* Ported from the pre-restyle stylesheet: layout for the feature areas these classes belong to. */
.studio-pan-canvas{cursor:grab;user-select:none;overscroll-behavior:contain}.studio-pan-canvas[data-panning=true]{cursor:grabbing}.studio-pan-canvas:focus-visible{outline:2px solid var(--blue);outline-offset:-3px}.studio-preview-hint{font-size:11px;color:var(--muted);margin:6px 0 0;line-height:1.35;flex-basis:100%}
[data-shortened=true]{outline:2px solid var(--red);outline-offset:-2px}
`;
