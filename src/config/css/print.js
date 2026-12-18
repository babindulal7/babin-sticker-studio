// Print Queue area CSS (.prt-*). Owner: the Print implementer (DESIGN_PLAN section D3).
// Shared rules come from components.js (.ui-*) and workspace.js (.studio-controls, .studio-preview).
// Colours are tokens only: no hex here, so the view follows light and dark themes.
export const PRINT_CSS = `
/* rail: one column of 44 px fields; each block is a .ui-card */
.prt-rail{display:flex;flex-direction:column;gap:12px;padding:12px}
.prt-tabs{flex-shrink:0;padding:0 12px}
.prt-rail[hidden],.prt-awaiting[hidden],.prt-awaiting:empty{display:none}
.prt-awaiting{padding:12px 12px 0}
.prt-body{display:flex;flex-direction:column;gap:12px;padding:12px 16px 16px}
.prt-stack{display:flex;flex-direction:column;gap:8px;min-width:0}
.prt-count{font-size:13px;color:var(--text-2);font-variant-numeric:tabular-nums}
.prt-headtext{display:flex;flex-direction:column;gap:2px;min-width:0}
.prt-subhead{margin:4px 0 0;font-size:13px;font-weight:600;color:var(--text-2)}
.prt-subhead:first-child{margin-top:0}
.prt-lede{margin:0;font-size:13px;line-height:1.4;color:var(--text-2)}
.prt-label{display:block;font-size:13px;font-weight:600;line-height:1.3;color:var(--text)}
.prt-mute{margin:0;font-size:13px;line-height:1.4;color:var(--text-2);overflow-wrap:anywhere}
.prt-meta{margin:4px 0 0;font-size:13px;line-height:1.4;color:var(--text-2);overflow-wrap:anywhere}
.prt-reason{margin:0;font-size:13px;line-height:1.4;color:var(--text-2);overflow-wrap:anywhere}
.prt-ok-line{display:flex;align-items:flex-start;gap:8px;font-size:14px;line-height:1.4}
.prt-ok-line>svg{flex-shrink:0;margin-top:2px}

/* status card: verdict, problems, stock */
.prt-verdict{display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.prt-problems{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}
.prt-problems li{display:flex;align-items:flex-start;gap:8px;font-size:14px;line-height:1.4;overflow-wrap:anywhere}
.prt-problems li>svg{flex-shrink:0;margin-top:2px}
.prt-problems li[data-tone="error"]>svg{color:var(--st-red-fg)}
.prt-problems li[data-tone="warn"]>svg{color:var(--st-amber-fg)}
.prt-more>summary{display:flex;align-items:center;min-height:var(--hit);padding:0 8px;font-size:14px;font-weight:600;cursor:pointer}
.prt-more>ul{margin:0;padding:0 0 0 8px;list-style:none;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.4}

/* preview bar between the status and the queue */
.prt-previewbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 16px;border-bottom:1px solid var(--border);background:var(--surface)}
.prt-pager,.prt-zoom{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
.prt-pager-text,.prt-zoom-value{font-size:13px;color:var(--text-2);font-variant-numeric:tabular-nums;white-space:nowrap}
.prt-zoom-value{min-width:48px;text-align:center}

/* queue */
.prt-queue{display:flex;flex-direction:column;gap:8px;padding:12px}
.prt-sort{display:flex;align-items:flex-end;gap:8px;min-width:0}
.prt-sort>.ui-field{flex:1 1 auto}
.prt-row{align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.prt-rowmain{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 140px}
.prt-name{margin:0;font-size:15px;font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.prt-sub{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;font-size:13px;color:var(--text-2)}
.prt-sub>.ui-status{max-width:100%;min-width:0;height:auto;min-height:24px;padding:3px 8px;line-height:1.25;white-space:normal;overflow-wrap:anywhere;text-align:left}
.prt-sku{font-size:13px;font-weight:600;color:var(--text);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.prt-lock{display:flex;align-items:flex-start;gap:6px;font-size:13px;line-height:1.35;color:var(--text-2)}
.prt-lock>svg{flex-shrink:0;margin-top:1px}
.prt-rowactions{display:flex;align-items:center;gap:8px;flex-shrink:0;margin-left:auto}
.prt-locked-qty{display:flex;align-items:center;gap:6px}
.prt-qty-value{min-width:28px;text-align:center;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums}

/* disclosures (cutter, stock editor) */
.prt-disclosure{min-width:0}
.prt-disclosure>summary{display:flex;align-items:center;min-height:var(--hit);padding:0 16px;font-size:15px;font-weight:600;list-style:none;cursor:pointer}
.prt-disclosure>summary::-webkit-details-marker{display:none}
.prt-disclosure>summary::after{content:"";margin-left:auto;width:8px;height:8px;border:solid var(--text-2);border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .15s}
.prt-disclosure[open]>summary::after{transform:rotate(-135deg)}
.prt-disclosure[open]>summary{border-bottom:1px solid var(--border)}
.prt-disclosure-body{display:flex;flex-direction:column;gap:12px;padding:12px 16px 16px}
.prt-subdisclosure{border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface)}
.prt-subdisclosure>summary{display:flex;align-items:center;min-height:var(--hit);padding:0 12px;font-size:14px;font-weight:600;list-style:none;cursor:pointer}
.prt-subdisclosure>summary::-webkit-details-marker{display:none}
.prt-subdisclosure>.prt-disclosure-body{padding:0 12px 12px}
.prt-scroll{max-height:420px;overflow-y:auto;overscroll-behavior:contain}
.prt-howto ol{margin:6px 0 0;padding:0 0 0 20px;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.5}

/* toggles: pressed is a quiet selected state, never the ink primary */
.prt-toggle{font-weight:600;justify-content:flex-start;width:100%}
.prt-toggle[aria-pressed="true"]{background:var(--nav-active);border-color:var(--text);color:var(--text);font-weight:600}

/* sticker gap slider */
.prt-range-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.prt-range{box-sizing:border-box;width:100%;min-height:var(--hit);margin:0;accent-color:var(--btn-bg);cursor:pointer}

/* outputs */
.prt-outputs{display:flex;flex-direction:column;gap:8px}
.prt-outputs .ui-btn{width:100%}
.prt-body .ui-btn{white-space:normal;text-align:center}
.prt-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.prt-pair .ui-btn{white-space:normal;min-width:0;text-align:center}

/* preview stage */
.prt-canvas{justify-content:flex-start;align-items:flex-start;cursor:grab}
.prt-canvas[data-panning="true"]{cursor:grabbing;user-select:none}
.prt-stage-empty{margin:auto;font-size:14px;color:var(--text-2)}
.prt-sheet{position:relative;flex-shrink:0;margin:auto;background:var(--paper-bg);box-shadow:var(--shadow-sticker)}
.prt-used{position:absolute;background:repeating-linear-gradient(45deg,var(--text-2) 0 4px,transparent 4px 8px);opacity:.35}
.prt-roll{margin:auto;border-radius:var(--r-sm);box-shadow:var(--shadow-sticker)}

/* action bar: fixed at the bottom of the rail */
.prt-actionbar{gap:8px}
.prt-actionbar .prt-reason{max-height:64px;overflow-y:auto}
.prt-primary{width:100%}

/* sheet reuse: the used-area lattice */
.prt-reuse{display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--border);padding-top:12px;--prt-cell:18px}
.prt-lattice-wrap{overflow:auto;max-width:100%}
.prt-lattice{display:inline-flex;flex-direction:column;gap:1px;padding:1px;border:1px solid var(--border);background:var(--border);user-select:none;touch-action:none}
/* Touch-action none keeps mouse, pen and (where the pointer is not coarse) touch drag-painting. On a coarse screen a touch pans the page or grid instead; a tap still toggles a square. */
@media(pointer:coarse){.prt-lattice{touch-action:manipulation}}
.prt-lattice-row{display:grid;grid-template-columns:repeat(var(--prt-cols,14),var(--prt-cell,18px));gap:1px}
.prt-cell{box-sizing:border-box;width:var(--prt-cell,18px);height:var(--prt-cell,18px);margin:0;padding:0;border:0;border-radius:0;background:var(--surface);cursor:pointer}
.prt-cell[aria-pressed="true"]{background:repeating-linear-gradient(45deg,var(--text-2) 0 3px,var(--surface-2) 3px 6px)}
.prt-cell:hover{filter:none}
.prt-cell:focus-visible{outline:2px solid var(--link);outline-offset:-2px;position:relative;z-index:1}
.prt-legend{display:flex;flex-wrap:wrap;align-items:center;gap:12px;font-size:13px;color:var(--text-2)}
.prt-swatch{display:inline-block;width:14px;height:14px;margin-right:6px;vertical-align:-2px;border:1px solid var(--input-line);background:var(--surface)}
.prt-swatch[data-used="true"]{background:repeating-linear-gradient(45deg,var(--text-2) 0 3px,var(--surface-2) 3px 6px)}
.prt-presets{display:flex;flex-wrap:wrap;gap:8px}
.prt-saved{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.prt-saved>span{flex:1 1 120px;min-width:0;overflow-wrap:anywhere;font-size:14px}
.prt-piece{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:14px}
.prt-piece .ui-input{width:96px;min-height:var(--hit)}

/* stock editor */
.prt-stock{display:flex;flex-direction:column;gap:10px;min-width:0}
.prt-stock-fields{display:flex;flex-direction:column;gap:12px;padding-top:12px}
.prt-stock-actions{display:flex;flex-direction:column;gap:12px}
.prt-stock-action{display:flex;flex-direction:column;gap:6px}
.prt-stock-action .ui-btn{width:100%}
.prt-stock-action .ui-help{margin:0}

/* queue extras: selection, thumbnails, quantity entry, undo, numbering, start square, awaiting list */
.prt-check-line{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:var(--hit);font-size:13px;color:var(--text)}
.prt-check-hit{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:44px;min-height:var(--hit);cursor:pointer}
.prt-check{flex-shrink:0;width:20px;height:20px;margin:0;accent-color:var(--btn-bg);cursor:pointer}
.prt-goto{width:auto;min-height:var(--hit)}
.prt-thumbs{display:grid;gap:4px;flex-basis:100%}
.prt-thumbs-list{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none;max-height:240px;overflow-y:auto}
.prt-thumb{display:grid;justify-items:center;gap:2px;min-width:var(--hit);min-height:var(--hit);padding:4px;border:1px solid var(--border);border-radius:var(--r-sm);background:var(--surface);color:var(--text-2);font:inherit;font-size:12px;cursor:pointer}
.prt-thumb[aria-current="page"]{border-color:var(--accent);color:var(--text);box-shadow:0 0 0 1px var(--accent)}
.prt-thumb-sheet{fill:var(--paper-bg);stroke:var(--border)}
.prt-thumb-label{fill:var(--accent);fill-opacity:.35;stroke:var(--accent);stroke-width:.5}
.prt-thumb-used{fill:var(--text-2);fill-opacity:.35}
.prt-queue .prt-thumb{flex-shrink:0;overflow:hidden;pointer-events:none;background:#fff;border-radius:var(--r-sm)}
.prt-undo{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface2);font-size:13px;color:var(--text)}
.prt-qty{display:flex;align-items:center;gap:4px}
.prt-qty-input{width:64px;min-height:var(--hit);padding:4px 2px;text-align:center;font-variant-numeric:tabular-nums}
.prt-numbering{display:flex;flex-direction:column;gap:8px;width:100%;padding:10px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface)}
.prt-numinput{width:88px;min-height:var(--hit)}
.prt-start{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;color:var(--text)}
.prt-start-input{width:72px;min-height:var(--hit)}
.prt-awaiting-list{display:grid;gap:4px;max-height:220px;overflow-y:auto;overscroll-behavior:contain}

/* sheet grid squares: a touch target on a phone and tablet (the grid scrolls sideways), dense on a desktop */
@media(max-width:1279px){.prt-reuse{--prt-cell:44px}}

@media(max-width:767px){
.prt-rail{padding:8px}
.prt-previewbar{padding:6px 12px}
.prt-queue{padding:8px}
.prt-disclosure-body{padding:12px}
.prt-pair{grid-template-columns:minmax(0,1fr)}
}

.prt-rail{gap:8px;padding:8px}
.prt-body{gap:8px;padding:8px 12px 10px}
.prt-card>.ui-card-head{padding:8px 12px}
.prt-empty{padding:14px 12px;gap:8px}
.prt-foot,.prt-actions{padding:8px 12px;gap:6px}
`;
