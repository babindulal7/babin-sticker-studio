// Production and calibration area CSS (.prod-*). Owner: the Production implementer (DESIGN_PLAN section D5).
// Selection state is ink, not red: the active tool and the selected canvas element use --text and --btn-bg.
// Layout follows the viewport bands only (OS 768 / 1280): tools on the RIGHT from 768px up, a strip on top
// below 768px, and the layout draft stacks below 1280px. Paper surfaces (layout canvas, photo marker ring,
// SVG proofs) use the --paper-* tokens, which stay light in both themes because they simulate printed material.
export const PRODUCTION_CSS = `
.studio-production{display:grid;flex:1;grid-template-columns:minmax(0,1fr) 220px;grid-template-areas:"content tools";min-width:0;min-height:0;overflow:auto;background:var(--canvas)}
.studio-production-content{grid-area:content;min-width:0;min-height:0;padding:24px;overflow:auto;overscroll-behavior:contain}
.studio-production-nav{grid-area:tools;display:flex;flex-direction:column;gap:4px;min-height:0;padding:12px;overflow:auto;border-left:1px solid var(--border);background:var(--surface)}
.prod-nav-title{margin:4px 8px 8px;font-size:13px;font-weight:600;color:var(--text-2)}
.prod-tool{box-sizing:border-box;display:flex;align-items:center;gap:10px;flex:none;width:100%;min-height:var(--hit);padding:0 12px;border:0;border-radius:var(--r-md);background:transparent;color:var(--text-2);font-family:inherit;font-size:14px;font-weight:500;line-height:1.2;text-align:left;white-space:nowrap;cursor:pointer;transition:background-color .12s ease,color .12s ease}
.prod-tool svg{flex-shrink:0}
.prod-tool[aria-current="true"]{background:var(--nav-active);color:var(--text);font-weight:600;border-radius:0 var(--r-md) var(--r-md) 0;box-shadow:inset 3px 0 0 var(--text)}
@media (hover:hover) and (pointer:fine){.prod-tool:not([aria-current="true"]):hover{background:var(--surface-2);color:var(--text)}}

.prod-page-title{margin:0;font-size:22px;font-weight:600;line-height:1.2}
.prod-page-sub{margin:4px 0 0;font-size:14px;line-height:1.5;color:var(--text-2)}
.prod-stack{display:flex;flex-direction:column;gap:12px;min-width:0}
.prod-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.prod-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;align-items:start;min-width:0}
.prod-fields .ui-field{min-width:0}
.prod-field-w{width:160px;max-width:100%}
.prod-note{margin:0;font-size:14px;line-height:1.5;color:var(--text-2);overflow-wrap:anywhere}
.prod-result{margin:0;font-size:14px;line-height:1.5;color:var(--text);overflow-wrap:anywhere}
.prod-result strong{font-weight:600}
.prod-reason{margin:0;font-size:13px;line-height:1.4;color:var(--text-2)}
.prod-list{margin:0;padding-left:18px;font-size:14px;line-height:1.5}
.prod-list li{overflow-wrap:anywhere}
.prod-mono{font-family:ui-monospace,"Cascadia Mono",Consolas,"SF Mono",monospace;font-size:14px;overflow-wrap:anywhere}
.prod-rule{border-top:1px solid var(--border);padding-top:12px}

/* Tool split: the preview (result) and the inputs (controls). Stacked below 1280px with the preview first;
   side by side from 1280px with the preview on the left and the inputs on the right (the OS band). */
.prod-split{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start;min-width:0}
.prod-split>*{min-width:0}
.prod-split>.prod-split-controls{order:2}
@media(min-width:1280px){.prod-split{grid-template-columns:minmax(0,1fr) minmax(240px,320px)}}
.prod-cal[data-touch="true"] .prod-cal-step,.prod-cal[data-touch="true"] .ui-input,.prod-cal[data-touch="true"] .ui-select,.prod-cal[data-touch="true"] .ui-btn{min-height:var(--hit)}

/* Overview tiles: the tone is carried by the chip (icon + word); the number is plain text */
.prod-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.prod-tile{display:flex;flex-direction:column;gap:10px;padding:12px 16px;min-width:0}
.prod-tile-count{font-size:24px;font-weight:600;line-height:1.1;color:var(--text);font-variant-numeric:tabular-nums}

/* Verify */
.prod-label-card{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);min-width:0}
.prod-scan{display:flex;flex-direction:column;gap:12px;padding-top:12px;border-top:1px solid var(--border);min-width:0}

/* Dimensions and the geometry proof */
.prod-proof{display:flex;flex-direction:column;gap:12px;padding-top:12px;border-top:1px solid var(--border);min-width:0}
.prod-proof-preview{max-width:100%;overflow-x:auto;margin:4px 0}
.prod-proof-svg{display:block;width:100%;max-width:330px;height:auto;background:var(--paper-bg);border:1px solid var(--paper-border)}
.prod-proof-rect{fill:color-mix(in srgb,var(--paper-text) 8%,var(--paper-bg));stroke:var(--paper-text);stroke-width:.4}
.prod-proof-cut{fill:none;stroke:var(--st-red-bg);stroke-width:.5}
.prod-proof-text{fill:var(--paper-text);font-size:3px}
.prod-legend{display:flex;flex-wrap:wrap;gap:8px 16px;font-size:13px;line-height:1.4;color:var(--text-2)}
.prod-swatch{display:inline-block;width:14px;height:10px;margin-right:6px;vertical-align:middle;border-radius:2px}
.prod-swatch--box{border:1px solid var(--text-2);background:var(--surface-3)}
.prod-swatch--cut{height:0;border-top:2px solid var(--st-red-bg);border-radius:0}

/* Placement editor */
.prod-placement{display:flex;flex-direction:column;gap:12px;min-width:0}
.prod-save{display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--border);min-width:0}
.prod-zones{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:4px 12px;margin:0;padding:0;border:0;min-width:0}
.prod-zones legend{padding:0;margin-bottom:8px;font-size:13px;font-weight:600;color:var(--text)}
.prod-file{box-sizing:border-box;display:block;width:100%;min-height:var(--hit);padding:6px 12px;border:1px dashed var(--input-line);border-radius:var(--r-md);background:var(--surface);color:var(--text);font-family:inherit;font-size:14px;cursor:pointer}
.prod-file::file-selector-button{min-height:32px;margin-right:12px;padding:0 12px;border:1px solid var(--border);border-radius:var(--r-sm);background:var(--surface-2);color:var(--text);font-family:inherit;font-weight:600;cursor:pointer}
.prod-photo-btn{position:relative;display:block;width:fit-content;max-width:100%;padding:0;border:0;background:none;line-height:0;cursor:crosshair}
.prod-photo-img{display:block;max-width:100%;height:auto;border:1px solid var(--border);border-radius:var(--r-sm)}
.prod-marker{position:absolute;width:20px;height:20px;transform:translate(-50%,-50%);border:3px solid var(--red);border-radius:50%;box-shadow:0 0 0 2px var(--paper-bg);pointer-events:none}

/* Layout editor: the canvas comes first in the DOM (focus order = visual order); canvas left, inspector right */
.studio-draft-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(240px,320px);grid-template-areas:"art controls" "art library";gap:16px;align-items:start;min-width:0}
.studio-draft-split>div:first-child{grid-area:art;min-width:0}
.studio-draft-split>div:nth-child(2){grid-area:controls;min-width:0}
.prod-draft-library{grid-area:library;min-width:0}
.prod-stage{min-width:0;padding:16px;border-radius:var(--r-lg);background:var(--preview-bg)}
.prod-canvas{position:relative;width:100%;max-width:560px;aspect-ratio:70/30;margin-bottom:12px;overflow:hidden;border:1px solid var(--paper-border);background:var(--paper-bg);color:var(--paper-text);box-shadow:var(--shadow-sticker)}
.prod-canvas-el{position:absolute;box-sizing:border-box;margin:0;padding:1px;overflow:hidden;touch-action:none;border:1px dashed var(--text-2);background:var(--paper-bg);color:var(--paper-text);font-family:inherit;font-size:clamp(7px,1.5vw,12px);line-height:1.2;cursor:move}
.prod-canvas-el[aria-pressed="true"]{border-color:var(--btn-bg);box-shadow:inset 0 0 0 1px var(--btn-bg);z-index:1}
.prod-canvas-el[data-locked="true"]{cursor:default;background:color-mix(in srgb,var(--paper-text) 8%,var(--paper-bg))}
.prod-canvas-el img{display:block;max-width:100%;max-height:100%;object-fit:contain}
.prod-chips{display:flex;flex-wrap:wrap;gap:8px}

/* Calibration wizards */
.prod-cal{display:flex;flex-direction:column;gap:16px;min-width:0;color:var(--text);font-size:14px}
.prod-cal-steps{row-gap:4px}
.prod-cal-step{display:inline-flex;align-items:center;gap:8px;min-height:var(--hit);padding:0 8px;border:0;border-radius:var(--r-md);background:none;color:var(--text-2);font-family:inherit;font-size:13px;font-weight:500;text-align:left;cursor:pointer}
.prod-cal-step:disabled{color:var(--disabled);cursor:not-allowed}
.ui-steps li[aria-current="step"] .prod-cal-step{color:var(--text);font-weight:600}
.ui-steps li[data-done="true"] .prod-cal-step{color:var(--text)}
.prod-cal-body{display:flex;flex-direction:column;gap:12px;min-width:0}
.prod-cal-footer{display:flex;flex-wrap:wrap;align-items:stretch;justify-content:space-between;gap:8px;padding-top:12px;border-top:1px solid var(--border)}
.prod-cal-footer-group{display:flex;flex-wrap:wrap;gap:8px}
.prod-nudge{display:flex;align-items:stretch;gap:6px;min-width:0}
.prod-nudge .ui-input{flex:1 1 0;min-width:0;width:auto}
.prod-cal-numbers{margin:0;padding-left:20px;font-size:14px;line-height:1.5;color:var(--text)}
.prod-cal-numbers li+li{margin-top:4px}
.prod-cal-body{display:flex;flex-direction:column;gap:12px;min-width:0}
.prod-chip-wrap .ui-status{height:auto;min-height:24px;padding-top:4px;padding-bottom:4px;white-space:normal;text-align:left;line-height:1.3}
.prod-diagram{display:block;max-width:100%;height:auto;overflow:visible}
.prod-diagram-plain{stroke:var(--text-2)}
.prod-diagram-corrected{stroke:var(--link)}
.prod-card-section{display:flex;flex-direction:column;gap:12px;min-width:0}
.prod-find{display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;min-width:0}
.prod-tnum{font-variant-numeric:tabular-nums}
.prod-backup{min-width:0}

@media(max-width:767px){
.studio-production{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);grid-template-areas:"tools" "content"}
.studio-production-nav{flex-direction:row;align-items:center;gap:4px;min-height:calc(var(--hit-floor) + 16px);padding:8px;overflow-x:auto;overflow-y:auto;border-left:0;border-bottom:1px solid var(--border);scrollbar-width:none}
.studio-production-nav::-webkit-scrollbar{display:none}
.studio-production-nav[data-more="true"]{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent)}
.prod-nav-title{display:none}
.prod-tool{flex:none;width:auto;min-width:var(--hit);min-height:var(--hit-floor);padding:0 12px}
.studio-production-content{padding:12px}
.studio-draft-split{grid-template-columns:minmax(0,1fr);grid-template-areas:"library" "art" "controls"}
.prod-draft-library .prod-rule{border-top:0;padding-top:0;border-bottom:1px solid var(--border);padding-bottom:12px}
.prod-cal-footer{flex-direction:column-reverse;align-items:stretch}
.prod-cal-footer-group{flex-direction:column}
.prod-cal-footer-group .ui-btn{width:100%}
}
@media(min-width:768px) and (max-width:1279px){
.studio-draft-split{grid-template-columns:minmax(0,1fr);grid-template-areas:"art" "controls" "library"}
}
/* Ported from the pre-restyle stylesheet: layout for the feature areas these classes belong to. */
.studio-production-content h1{font-size:18px!important;margin:0 0 8px}
:where(.studio-production-content h2){font-size:15px;margin:0 0 8px}
:where(.studio-production-content p){font-size:12px;line-height:1.5}
.studio-tool-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(200px,280px);gap:12px;align-items:start}.studio-tool-controls{order:2;min-width:0;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:12px;display:grid;gap:10px;font-size:12px}.studio-tool-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.studio-tool-result{min-width:0;background:var(--canvas);border:1px solid var(--border);border-radius:8px;padding:12px;overflow-wrap:anywhere}.studio-tool-result h3{font-size:13px;margin:0 0 8px}.studio-tool-controls fieldset{min-width:0;border:1px solid var(--border);border-radius:6px;margin:0;padding:6px}.studio-tool-controls input,.studio-tool-controls select,.studio-tool-controls textarea{min-width:0;max-width:100%;box-sizing:border-box}.studio-tool-placeholder{padding:24px 12px;border:1px dashed var(--border-hover);border-radius:6px;color:var(--muted);font-size:12px;text-align:center}.studio-tool-result img{max-width:100%}.studio-production-content{overflow-wrap:anywhere}.studio-production-nav button{white-space:normal}.studio-tool-controls label{line-height:1.45}
/* No 155 px gutter track here: below 768 px the tool strip stacks above the content, and from 768 px the base tool column applies. */
@media(max-width:1000px) and (min-width:641px){.studio-production-content{padding:10px}.studio-tool-split{grid-template-columns:1fr}}
@media(max-width:640px){.studio-tool-split{grid-template-columns:1fr}.studio-tool-controls,.studio-tool-result{padding:10px}}
`;
