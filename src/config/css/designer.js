// Designer area CSS (.dsg-*). Owner: the Designer implementer (DESIGN_PLAN section D2).
// Built on the shared kit (.ui-* in components.js) and the shared workspace grid (.studio-* in workspace.js).
// Colour comes only from tokens (var(--*)). Dynamic values that cannot be classes (the size previews, the swatch
// colours) are the only inline styles left in the Designer; the sticker artwork keeps its own inline styles.
export const DESIGNER_CSS = `
.dsg-section{min-width:0;margin:0;padding:16px;border:0;border-bottom:1px solid var(--border)}
.dsg-title{margin:0 0 12px;padding:0;color:var(--text);font-size:16px;font-weight:600;line-height:1.3}
.dsg-stack{display:flex;flex-direction:column;gap:12px;min-width:0}
.dsg-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.dsg-item-name{margin:0;font-size:16px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
.dsg-item-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:4px;color:var(--text-2);font-size:13px;line-height:1.4}
.dsg-style-thumb{display:inline-flex;align-items:center;gap:4px;flex-shrink:0}
.dsg-style-thumb-more{color:var(--text-2);font-size:12px;font-variant-numeric:tabular-nums}
.dsg-count{margin:0;color:var(--text-2);font-size:13px;font-variant-numeric:tabular-nums}
.dsg-list{display:grid;gap:8px;max-height:min(360px,50dvh);padding:2px;overflow-y:auto;overscroll-behavior:contain}
.dsg-disclosure{min-width:0}
.dsg-disclosure>summary{display:flex;align-items:center;gap:8px;min-height:var(--hit);color:var(--link);font-size:14px;font-weight:600;list-style:none;cursor:pointer}
.dsg-disclosure>summary::-webkit-details-marker{display:none}
.dsg-disclosure>summary::after{content:"";width:7px;height:7px;margin-left:4px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .15s}
.dsg-disclosure[open]>summary::after{transform:rotate(-135deg)}
.dsg-disclosure[open]>.dsg-stack{padding-top:4px}
.dsg-stack-choice{flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;min-height:56px;padding-right:40px}
.dsg-stack-choice[aria-pressed="true"]::after{position:absolute;top:50%;right:16px;margin:-7px 0 0}
.dsg-sizes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0}
.dsg-size{display:grid;grid-template-columns:auto minmax(0,1fr) 14px;align-items:center;column-gap:8px;row-gap:6px;min-height:56px;padding-right:12px}
.dsg-size-mini{display:block;flex-shrink:0;border:1.5px solid var(--text-2);border-radius:2px}
.dsg-size-text{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
.dsg-size-name{min-width:0;font-size:13px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
.dsg-size::after{grid-column:3;grid-row:1;margin-left:0;justify-self:center}
.dsg-size>.dsg-size-chip{grid-column:1 / -1;justify-self:start;height:22px;padding:0 6px;font-size:12px}
.dsg-colours{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;min-width:0}
.dsg-colour{min-height:56px;gap:8px;padding:8px 10px 8px 12px}
.dsg-swatch{display:block;flex-shrink:0;width:20px;height:20px;border:1px solid var(--input-line);border-radius:4px}
.dsg-seq{color:var(--text-2);font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dsg-zoom{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dsg-zoom-read{min-width:48px;color:var(--text);font-size:14px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums}
.dsg-actions{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.dsg-actions .ui-btn{width:100%;white-space:normal;text-align:center}
.dsg-reason{margin:0;color:var(--text-2);font-size:13px;line-height:1.4}
.dsg-record{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.dsg-smart{display:grid;gap:8px;min-width:0;font-size:13px}
.dsg-smart-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;min-width:0;padding-bottom:6px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}
.dsg-preview-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 18px 0;min-width:0}
.dsg-preview-tools .ui-select{min-height:var(--hit);padding:4px 8px;font-size:12px}
.dsg-shortened{margin:0;padding:4px 18px 6px;color:var(--text-2);font-size:12px;line-height:1.4}
.dsg-stage{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:24px;min-width:0;margin:auto}
.dsg-piece{display:grid;flex-shrink:0;justify-items:center;gap:8px}
.dsg-caption{margin:0;color:var(--text-2);font-size:12px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.dsg-sticker{box-shadow:var(--shadow-sticker);outline:1px solid var(--border);outline-offset:0}
.dsg-empty{margin:auto}
/* Quick and Advanced */
.dsg-panels{position:sticky;top:0;z-index:2;padding:8px 16px;border-bottom:1px solid var(--border);background:var(--surface)}
[data-testid="designer-advanced"]:focus{outline:none}
.dsg-panels .ui-seg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
/* The design and preview tools, above the preview */
.dsg-toolbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;flex-shrink:0;padding:2px 8px;border-bottom:1px solid var(--border);background:var(--surface)}
.dsg-toolbar-group{display:flex;align-items:center;gap:2px}
.dsg-toolbar .dsg-zoom{flex-wrap:nowrap;gap:2px}
.dsg-toolbar .ui-btn{min-height:var(--hit)}
.dsg-toolbar-word{margin-left:6px}
.dsg-section .dsg-row>.ui-btn{max-width:100%;white-space:normal}
@media(max-width:1279px){.dsg-toolbar{padding:0 4px}.dsg-toolbar-word{display:none}}
.dsg-actions--batch{grid-template-columns:repeat(2,minmax(0,1fr))}
.dsg-actions--batch>:first-child{grid-column:1 / -1}
.dsg-actions--batch.dsg-actions--solo>*{grid-column:1 / -1}
/* The check before a batch is queued */
.dsg-review-summary{margin:0;color:var(--text);font-size:15px;font-weight:600;line-height:1.4}
.dsg-review-grid{position:relative;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,252px),1fr));gap:12px;margin:0;padding:0;list-style:none}
.dsg-review-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;padding:12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface)}
/* A card that is filtered out keeps its layout, because its text is still measured. */
.dsg-review-card[data-filtered]{position:absolute;top:0;left:0;width:252px;visibility:hidden;pointer-events:none}
.dsg-review-card .ui-help{overflow-wrap:anywhere}
.dsg-review-card>.ui-btn{margin-top:auto}
.dsg-review-stage{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;box-sizing:border-box;width:100%;min-height:136px;padding:8px;border-radius:var(--r-sm);background:var(--preview-bg)}
.dsg-review-sticker{flex-shrink:0;overflow:hidden;box-shadow:var(--shadow-sticker)}
.dsg-review-drawn{width:max-content;transform-origin:0 0}
.dsg-review-name{margin:0;font-size:14px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}

/* Settings modal (SettingsModal.jsx) */
.dsg-set{min-width:0;margin:0;padding:12px 16px 16px;border-radius:var(--r-lg)}
.dsg-set-legend{padding:0 6px;color:var(--text);font-size:16px;font-weight:600;line-height:1.3}
.dsg-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px;min-width:0}
.dsg-logo-box{display:grid;place-items:center;flex-shrink:0;width:80px;height:80px;overflow:hidden;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface-2)}
.dsg-logo-img{max-width:100%;max-height:100%;object-fit:contain}
.dsg-colour-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-width:0}
.dsg-colour-card{min-height:96px;flex-direction:column;justify-content:center;gap:6px;padding:10px 8px;text-align:center}
.dsg-colour-card[aria-checked="true"]::after{position:absolute;top:8px;right:8px;margin:0}
.dsg-swatch-chip{display:block;width:40px;height:40px;border:1px solid var(--input-line);border-radius:var(--r-sm)}
.dsg-plain-list{margin:4px 0 0;padding:0 0 0 20px;font-size:13px;line-height:1.5}
.dsg-inline-status{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:12px;font-weight:600}
.dsg-set-split{display:grid;grid-template-columns:minmax(0,200px) minmax(0,1fr);gap:16px;align-items:start;min-width:0}
.dsg-set-tabs.ui-tabs{flex-direction:column;align-items:stretch;gap:2px;overflow:visible;border-bottom:0}
.dsg-set-tabs.ui-tabs .ui-tab{justify-content:flex-start;border-bottom:0;border-left:2px solid transparent}
.dsg-set-tabs.ui-tabs .ui-tab[aria-selected="true"]{border-left-color:var(--text)}
.dsg-set-content{display:flex;flex-direction:column;gap:12px;min-width:0;overflow-wrap:anywhere}
.dsg-set-content [role="tabpanel"]{min-width:0}
.dsg-set-tabs .ui-tab{min-width:44px}
@media(max-width:1279px){
.dsg-set-split{grid-template-columns:minmax(0,1fr);gap:12px}
.dsg-set-tabs.ui-tabs{flex-direction:row;align-items:center;gap:4px;overflow-x:auto;border-bottom:1px solid var(--border)}
.dsg-set-tabs.ui-tabs .ui-tab{border-bottom:2px solid transparent;border-left:0}
.dsg-set-tabs.ui-tabs .ui-tab[aria-selected="true"]{border-bottom-color:var(--text);border-left-color:transparent}
}
@media(max-width:767px){
/* Four settings categories stay visible on phones instead of overflowing the tab strip. */
.dsg-set-tabs.ui-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch;overflow:visible}
.dsg-set-tabs.ui-tabs .ui-tab{width:100%;min-width:44px;min-height:44px;justify-content:center;padding:4px 8px;white-space:normal}
.dsg-set-tabs.ui-tabs .ui-tab svg{flex-shrink:0}
.dsg-section{padding:12px}
.dsg-actions{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.dsg-actions--solo{grid-template-columns:minmax(0,1fr)}
.dsg-panels{padding:6px 12px}
}
/* Product / location / other source controls use the same tokens as the Skin shell. */
.dsg-source-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;min-width:0;padding:4px;background:var(--surface-2);border:1px solid var(--border);border-radius:var(--r-md)}
.dsg-source-tabs>.ui-choice{position:relative;min-width:0;min-height:var(--hit);padding:8px 5px;justify-content:center;text-align:center;white-space:normal;font-size:12px;line-height:1.25}
.dsg-source-tabs>.ui-choice>span{min-width:0;overflow-wrap:anywhere}
.dsg-source-tabs>.ui-choice::after{display:none}
.dsg-source-tabs>.ui-choice[aria-pressed="true"]{background:var(--surface);border-color:var(--border-hover)}
.dsg-source-tabs>.ui-choice:focus-visible{outline:2px solid var(--link);outline-offset:1px}
/* Designer inspector widths and chrome. Scoped to .dsg-workspace so the shared Print grid in workspace.js is unchanged. */
.dsg-workspace .ui-actionbar-info{margin:0}
.dsg-selection{grid-area:selection;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;background:var(--surface);border-right:1px solid var(--border)}
.dsg-selection-head{display:grid;gap:8px;flex-shrink:0;padding:12px;border-bottom:1px solid var(--border)}
.dsg-selection-head>.dsg-title{margin:0}
.dsg-selection-list{display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0;padding:8px;overscroll-behavior:contain}
.dsg-selection-list>.ui-choice{width:100%;flex-shrink:0;text-align:left;overflow-wrap:anywhere;white-space:normal}
.dsg-selection-toggle{display:none}
@media(min-width:1280px){
.studio-workspace.dsg-workspace{grid-template-columns:clamp(190px,19vw,260px) minmax(0,1fr) clamp(320px,27vw,380px);grid-template-areas:"selection preview controls"}
.studio-workspace.dsg-workspace[data-controls="collapsed"]{grid-template-columns:clamp(190px,19vw,260px) minmax(0,1fr);grid-template-areas:"selection preview"}
.studio-workspace.dsg-workspace[data-batch="collapsed"]{grid-template-columns:minmax(0,1fr) clamp(320px,27vw,380px);grid-template-areas:"preview controls"}
.studio-workspace.dsg-workspace[data-batch="collapsed"]>.dsg-selection{display:none}
.studio-workspace.dsg-workspace[data-batch="collapsed"][data-controls="collapsed"]{grid-template-columns:minmax(0,1fr);grid-template-areas:"preview"}
}
@media(min-width:768px) and (max-width:1279px){
.studio-workspace.dsg-workspace{grid-template-columns:clamp(140px,17vw,210px) minmax(0,1fr) clamp(270px,32vw,340px);grid-template-rows:minmax(0,1fr);grid-template-areas:"selection preview controls"}
.studio-workspace.dsg-workspace[data-controls="collapsed"]{grid-template-columns:clamp(140px,17vw,210px) minmax(0,1fr);grid-template-areas:"selection preview"}
.dsg-colour{padding:8px 8px 8px 10px;gap:6px}
/* The Selected products column is 140 px here, so its button labels wrap instead of running past the border. */
.dsg-selection-head>.ui-btn{width:100%;min-width:0;white-space:normal;text-align:center}
.dsg-selection .studio-drawer-head{flex-wrap:wrap}
.dsg-selection .studio-drawer-toggle{max-width:100%}
}
@media(min-width:768px) and (max-width:959px){
.dsg-workspace .dsg-sizes{grid-template-columns:minmax(0,1fr)}
.dsg-workspace .dsg-size>.dsg-size-chip{max-width:100%}
}
@media(max-width:767px){
.studio-workspace.dsg-workspace{position:relative;box-sizing:border-box;height:100%;max-height:100%;grid-template-rows:44px minmax(0,46%) minmax(0,1fr);grid-template-areas:"selection" "preview" "controls";overflow:hidden}
  @media(max-width:767px) and (min-height:600px){.studio-workspace.dsg-workspace{grid-template-rows:44px minmax(max(46%,260px),46%) minmax(0,1fr)}}
.dsg-workspace>.studio-controls{overflow:hidden}
.dsg-workspace .studio-controls-scroll{min-height:0;flex:1 1 0}
.dsg-workspace .studio-preview-scroll{padding:4px 8px}
.dsg-workspace .ui-actionbar{padding:8px 12px;gap:4px}
.dsg-workspace .dsg-actions .ui-btn{min-height:44px}
.dsg-selection{border-right:0;border-bottom:1px solid var(--border);overflow:visible;position:relative;z-index:3}
.dsg-selection-toggle{display:flex;min-height:44px;width:100%;justify-content:center;border-radius:0}
.dsg-selection-head,.dsg-selection-list{display:none}
.dsg-selection[data-expanded=true]>.dsg-selection-head{position:absolute;top:44px;left:0;right:0;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px;background:var(--surface);max-height:42vh;overflow:auto;box-shadow:var(--shadow-sticker)}
.dsg-selection[data-expanded=true]>.dsg-selection-list{display:flex;position:absolute;top:calc(44px + 42vh);left:0;right:0;flex-direction:row;max-height:80px;padding:4px 8px;overflow-x:auto;background:var(--surface);box-shadow:var(--shadow-sticker)}
.dsg-selection-head>.dsg-title{font-size:13px}
.dsg-selection-head>.ui-input{max-width:100%}
.dsg-selection-list>.ui-choice{width:180px;min-height:44px;max-height:72px}
.dsg-preview-tools{padding:6px 12px 0}
.dsg-preview-tools .ui-field{flex:1 1 100%;flex-direction:row;align-items:center;gap:8px}
.dsg-preview-tools .ui-label{white-space:nowrap}
.dsg-preview-tools .ui-select{flex:1 1 auto;min-width:0;font-size:16px}
.dsg-shortened{padding:2px 12px 4px;max-height:52px;overflow-y:auto}
}
/* Ported from the pre-restyle stylesheet: layout for the feature areas these classes belong to. */
.studio-section{padding:12px 14px;border-bottom:1px solid var(--border);min-width:0}
.studio-section-title{font-size:11px;font-weight:750;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 10px}
.studio-size-grid{display:grid!important;grid-template-columns:minmax(0,1fr);gap:6px!important}
.studio-size-grid>button{white-space:normal!important;text-align:left;min-height:36px}
.studio-size-grid>select{width:100%;min-height:36px}
.studio-control-group{display:flex;align-items:center;flex-wrap:wrap;gap:8px}

.fd-host{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;overflow:hidden;background:var(--canvas)}
.fd-mode-bar{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;flex-shrink:0;padding:6px 12px;border-bottom:1px solid var(--border);background:var(--surface)}.fd-mode-bar>.ui-chip{flex-shrink:0;white-space:nowrap}
.fd-root{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;overflow:hidden}
.fd-topbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 16px;border-bottom:1px solid var(--border);background:var(--surface)}
.fd-subtabs{display:flex;align-items:center;gap:4px;overflow-x:auto}
.fd-topbar-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.fd-name-input{width:190px;font-size:13px;font-weight:600}
.fd-save-badge{font-size:12px;font-weight:600;color:var(--text-2);padding:0 6px}
.fd-qty-inline{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--text-2)}
.fd-qty-num{width:64px;text-align:center}
.fd-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 16px;border-bottom:1px solid var(--border);background:var(--surface-2);font-size:13px}
.fd-stage-layout{display:grid;grid-template-columns:250px minmax(0,1fr) 290px;flex:1;min-width:0;min-height:0;overflow:hidden;transition:grid-template-columns .22s cubic-bezier(.22,1,.36,1)}
.fd-stage-layout[data-left="collapsed"]{grid-template-columns:minmax(0,1fr) 290px}
.fd-stage-layout[data-right="collapsed"]{grid-template-columns:250px minmax(0,1fr)}
.fd-stage-layout[data-left="collapsed"][data-right="collapsed"]{grid-template-columns:minmax(0,1fr)}
.fd-panel{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0;overflow:auto;padding:12px;background:var(--surface);scrollbar-gutter:stable}
.fd-panel-left{border-right:1px solid var(--border)}
.fd-panel-right{border-left:1px solid var(--border)}
.fd-heading{margin:0;font-size:13px;font-weight:700;color:var(--text)}
.fd-subhead{font-size:12px;font-weight:700;color:var(--text-2)}
.fd-tool-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.fd-tool-btn{justify-content:flex-start;padding:6px 8px;font-size:12px;min-height:var(--hit)}
.fd-tool-btn::after{display:none}
.fd-layers-section{display:flex;flex-direction:column;gap:8px;min-height:0}
.fd-layer-list{display:flex;flex-direction:column;gap:4px}
.fd-layer-row{display:flex;align-items:center;gap:4px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);padding:2px 4px}
.fd-layer-row.is-active{border-color:var(--text);background:var(--surface-2)}
.fd-layer-select{display:flex;align-items:center;justify-content:space-between;gap:6px;flex:1;min-width:0;min-height:var(--hit);border:0;background:none;color:var(--text);font:inherit;font-size:12px;font-weight:600;cursor:pointer;text-align:left;padding:0 6px}
.fd-layer-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fd-layer-type{font-size:11px;color:var(--text-2);flex-shrink:0}
.fd-icon-btn{display:inline-flex;align-items:center;justify-content:center;min-width:var(--hit);min-height:var(--hit);border:0;border-radius:var(--r-sm);background:none;color:var(--text-2);cursor:pointer}
.fd-center-stage{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;background:var(--preview-bg)}
.fd-canvas-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 12px;border-bottom:1px solid var(--border);background:var(--surface)}
.fd-row{display:flex;align-items:center;gap:6px}
.fd-dim-pill{font-size:12px;font-weight:700;color:var(--text);padding:0 6px}
.fd-zoom-readout{font-size:12px;font-weight:600;color:var(--text-2);min-width:40px;text-align:center}
.fd-preflight-bar{padding:6px 12px;border-bottom:1px solid var(--border);background:var(--surface-2);color:var(--text);font-size:12px}
.fd-canvas-scroll{display:flex;align-items:safe center;justify-content:safe center;flex:1;min-width:0;min-height:0;overflow:auto;padding:24px;background-image:radial-gradient(var(--dot) 1px,transparent 1px);background-size:16px 16px}
.fd-canvas-wrap{position:relative;display:inline-block}
.fd-ruler{position:absolute;background:var(--surface);border:1px solid var(--border);color:var(--text-2);font-size:9px;overflow:hidden;pointer-events:none;user-select:none}
.fd-ruler-x{top:0;border-bottom:1px solid var(--border)}
.fd-ruler-y{left:0;border-right:1px solid var(--border)}
.fd-tick-x{position:absolute;top:2px;border-left:1px solid var(--border);padding-left:2px;height:100%}
.fd-tick-y{position:absolute;left:2px;border-top:1px solid var(--border);padding-top:1px;width:100%}
.fd-artboard{position:relative;box-shadow:0 6px 24px rgba(0,0,0,.14);background:var(--surface)}
.fd-guide-bleed{position:absolute;border:1px dashed var(--link);pointer-events:none;box-sizing:border-box}
.fd-guide-safe{position:absolute;border:1px dashed var(--text-2);opacity:.55;pointer-events:none;box-sizing:border-box}
.fd-layer-hit{position:absolute;box-sizing:border-box;border:1px solid transparent;cursor:move}
.fd-layer-hit:hover{border-color:var(--link)}
.fd-layer-hit.is-selected{border:1.5px solid var(--link);background:rgba(37,99,235,.05)}
.fd-layer-hit.is-locked{cursor:not-allowed;border-style:dashed}
.fd-handle{position:absolute;width:10px;height:10px;padding:0;border:1.5px solid var(--link);border-radius:2px;background:var(--surface);cursor:pointer}
.fd-handle-nw{left:-5px;top:-5px;cursor:nwse-resize}
.fd-handle-ne{right:-5px;top:-5px;cursor:nesw-resize}
.fd-handle-sw{left:-5px;bottom:-5px;cursor:nesw-resize}
.fd-handle-se{right:-5px;bottom:-5px;cursor:nwse-resize}
.fd-handle-rot{left:50%;top:-18px;transform:translateX(-50%);border-radius:50%;cursor:grab}
.fd-inspector-stack{display:flex;flex-direction:column;gap:10px}
.fd-field-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.fd-field{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;color:var(--text-2)}
.fd-presets-block{display:flex;flex-direction:column;gap:6px}
.fd-preset-list{display:flex;flex-wrap:wrap;gap:6px}
.fd-grid-page{display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;overflow:auto;padding:16px}
.fd-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.fd-template-card{display:flex;flex-direction:column;gap:10px;padding:12px}
.fd-thumb-box{display:flex;align-items:center;justify-content:center;min-height:110px;padding:10px;border-radius:var(--r-md);background:var(--preview-bg);overflow:hidden}
.fd-card-meta{display:flex;flex-direction:column;gap:6px}
.fd-assets-footer{display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--border)}
.fd-batch-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px}
.fd-batch-card{display:flex;flex-direction:column;gap:10px;padding:14px}
@media(max-width:1023px){
.fd-stage-layout{grid-template-columns:minmax(0,1fr);grid-auto-rows:auto;overflow:auto}
.fd-panel-left,.fd-panel-right{border:0;border-bottom:1px solid var(--border)}
}

.fd-stage-layout{display:grid;grid-template-columns:46px 264px minmax(0,1fr) 292px;gap:10px;min-height:0;flex:1}
.fd-stage-layout[data-left="collapsed"]{grid-template-columns:46px minmax(0,1fr) 292px}
.fd-stage-layout[data-right="collapsed"]{grid-template-columns:46px 264px minmax(0,1fr)}
.fd-stage-layout[data-left="collapsed"][data-right="collapsed"]{grid-template-columns:46px minmax(0,1fr)}
.fd-tool-rail{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;background:var(--surface);border:1px solid var(--border);border-radius:var(--r-lg);overflow-y:auto}
.fd-rail-btn{width:36px;min-height:36px;padding:0;border:1px solid transparent;border-radius:var(--r-md);background:transparent;color:var(--text-2);font-size:11px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s ease,color .15s ease,border-color .15s ease}
.fd-rail-btn:hover{background:var(--surface-2);color:var(--text)}
.fd-rail-btn[aria-pressed="true"]{background:var(--surface-2);border-color:var(--accent);color:var(--accent)}
.fd-rail-sep{width:24px;height:1px;background:var(--border);margin:4px 0}
.fd-dpi-select{width:auto;min-width:86px;padding:4px 8px;font-size:12px}
.fd-artboard-wrap{position:relative;box-shadow:0 6px 22px rgba(15,23,42,.14);border-radius:2px}
.fd-artboard-wrap.is-thermal-preview .fd-artboard-svg{filter:grayscale(1) contrast(2.35)}
.fd-overlay-svg{position:absolute;inset:0;display:block;overflow:visible}
.fd-canvas-stage.is-drag-over{outline:2px dashed var(--accent);outline-offset:-4px}
.fd-thermal-badge,.fd-pen-hint{position:absolute;left:6px;bottom:6px;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(15,23,42,.86);color:#fff;pointer-events:none}
.fd-status-bar{display:flex;flex-wrap:wrap;align-items:center;gap:14px;padding:6px 12px;background:var(--surface);border:1px solid var(--border);border-radius:var(--r-md);font-size:12px;color:var(--text-2)}
.fd-status-save{margin-left:auto;font-weight:700;color:var(--text)}
.fd-equip-list{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;padding-right:4px}
.fd-equip-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface-2);font-size:12px}
@media(max-width:1180px){
.fd-stage-layout,.fd-stage-layout[data-left="open"],.fd-stage-layout[data-right="open"]{grid-template-columns:46px minmax(0,1fr)}
.fd-stage-layout>.fd-panel{grid-column:1 / -1}
}

.fd-canvas-stage{position:relative;display:flex;align-items:center;justify-content:center;min-height:100%;padding:24px;box-sizing:border-box;overflow:auto}
.fd-canvas-frame{position:relative;display:inline-block;flex-shrink:0}
.fd-ruler-corner{position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;color:var(--text-2);background:var(--surface);border-right:1px solid var(--border);border-bottom:1px solid var(--border);user-select:none}
.fd-ruler-x{position:absolute;top:0;background:var(--surface);border-bottom:1px solid var(--border);overflow:hidden;user-select:none}
.fd-ruler-y{position:absolute;left:0;background:var(--surface);border-right:1px solid var(--border);overflow:hidden;user-select:none}
.fd-ruler-tick-x{position:absolute;top:3px;transform:translateX(-50%);font-size:9px;font-weight:600;color:var(--text-2);line-height:1;padding-top:6px;border-left:1px solid var(--border);padding-left:2px}
.fd-ruler-tick-y{position:absolute;left:2px;transform:translateY(-50%);font-size:9px;font-weight:600;color:var(--text-2);line-height:1;border-top:1px solid var(--border);padding-top:1px}
.fd-artboard-svg>svg{width:100%;height:100%;display:block}

.cmd-palette{display:flex;flex-direction:column;gap:10px}
.cmd-search-wrap{display:flex;align-items:center;gap:8px;padding:0 10px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface)}
.cmd-search-input{border:none;background:transparent;box-shadow:none;padding-left:0}
.cmd-list{display:flex;flex-direction:column;gap:3px;max-height:340px;overflow-y:auto}
.cmd-item{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border:1px solid transparent;border-radius:var(--r-md);background:transparent;color:var(--text);text-align:left;font-size:13px;cursor:pointer}
.cmd-item:hover,.cmd-item.is-active{background:var(--surface-2);border-color:var(--border)}
.cmd-item-label{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmd-item-meta{font-size:11px;color:var(--text-2);flex-shrink:0}
.settings-search-bar{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}
.settings-search-results{display:flex;flex-wrap:wrap;gap:6px}
.fd-context-backdrop{position:fixed;inset:0;z-index:80}
.fd-context-menu{position:fixed;min-width:176px;padding:6px;background:var(--surface);border:1px solid var(--border);border-radius:var(--r-md);box-shadow:0 10px 28px rgba(15,23,42,.22);display:flex;flex-direction:column;gap:2px}
.fd-context-menu button{width:100%;padding:7px 10px;border:none;border-radius:var(--r-sm);background:transparent;color:var(--text);text-align:left;font-size:12px;font-weight:600;cursor:pointer}
.fd-context-menu button:hover{background:var(--surface-2)}

.fd-host>.studio-workspace{flex:1;min-height:0}
.fd-save-badge{min-width:76px;text-align:center;flex-shrink:0;white-space:nowrap;display:inline-block}
.fd-canvas-toolbar{flex-wrap:nowrap;overflow-x:auto;min-height:46px;scrollbar-width:thin}
.fd-canvas-toolbar .fd-row{flex-wrap:nowrap;flex-shrink:0}
.fd-focus-btn{min-width:64px}
.fd-focus-btn[aria-pressed="true"]{background:var(--nav-active);border-color:var(--text);color:var(--text)}
.fd-layer-hit{border:1.5px solid transparent}
.fd-layer-hit.is-selected{border-color:var(--link);background:rgba(37,99,235,.05)}

.fd-mode-bar--header{padding:0;border-bottom:0;background:transparent;gap:4px}
.fd-mode-bar--header>.ui-chip{padding:0 10px;font-size:12.5px}
.dsg-workspace .dsg-section{padding:10px 12px}
.dsg-workspace .dsg-stack{gap:8px}
.dsg-workspace .dsg-foot,.dsg-workspace .studio-controls-foot{padding:8px 12px;gap:6px}
.dsg-workspace .dsg-actions{gap:6px}
.dsg-workspace .dsg-actions .ui-btn{min-height:44px;padding:6px 10px;font-size:12.5px;line-height:1.2}
  .dsg-workspace .dsg-actions .ui-btn.ui-btn--tall{min-height:var(--hit-primary)}
.dsg-workspace .dsg-actions--batch>:not(:first-child){white-space:nowrap}
`;
