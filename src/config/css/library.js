import { SKIN_LAYOUT } from "../skinReference.js";

// Library area CSS (.lib-*). Owner: the Library implementer (DESIGN_PLAN section D1).
// Shared rules come from components.js (.ui-*); this file only adds Library-specific layout.

export const LIBRARY_CSS = `
/* No scrollbar-gutter on .lib-controls or .lib-content: the 60 px filter rail and the table at 1280 px have no room
   for a reserved scrollbar, and the reserve cut the rail's Filters button and pushed the table 11 px wide. */
.lib{display:grid;grid-template-columns:240px minmax(0,1fr);grid-template-rows:minmax(0,1fr);flex:1;min-width:0;min-height:0;overflow:auto;background:var(--canvas);transition:grid-template-columns .22s cubic-bezier(.22,1,.36,1)}
.lib-controls{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:14px;border-right:1px solid var(--border);background:var(--surface)}
.lib-controls>*{flex-shrink:0}
.lib-content{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:auto;background:var(--canvas)}
.lib-head{display:flex;flex-direction:column;gap:8px;flex-shrink:0;padding:12px 24px;border-bottom:1px solid var(--border);background:var(--surface)}
.lib-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-height:var(--hit)}
.lib-count{margin:0;color:var(--text-2);font-size:14px;font-variant-numeric:tabular-nums}
.lib-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-left:auto}
.lib-bulk{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-height:var(--hit);padding:4px 0}
.lib-bulk-count{margin:0 auto 0 0;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.lib-bulk-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.lib-bulk-sep{display:inline-block;width:1px;height:28px;margin:0 4px;background:var(--border)}
.lib-dock{flex-shrink:0;padding:8px 24px;border-top:1px solid var(--border);background:var(--surface)}
.lib-search{min-width:0}
.lib-tabs{flex-direction:column;align-items:stretch;gap:2px;overflow:visible;border-bottom:0}
.lib-tabs>.ui-tab{width:100%;justify-content:space-between;min-height:var(--hit);padding:0 12px;border-bottom:0;border-left:3px solid transparent;border-radius:var(--r-md)}
.lib-tabs>.ui-tab[aria-pressed="true"]{border-left-color:var(--text)}
.lib-cats{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.lib-link-filter{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.lib-cats>.ui-chip,.lib-link-filter>.ui-chip{min-height:var(--hit)}
.lib-active{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding-bottom:8px;color:var(--text-2);font-size:13px}
.lib-active .ui-chip{min-height:var(--hit);padding:0 12px;font-size:13px}
.lib-filter-head{display:flex;flex-shrink:0;align-items:center;min-width:0}
.lib-filter-toggle{position:relative;display:flex;align-items:center;gap:8px;flex:1 1 auto;box-sizing:border-box;min-width:0;min-height:var(--hit);padding:0 12px;border:1px solid var(--input-line);border-radius:var(--r-md);background:var(--surface);color:var(--text);font-family:inherit;font-size:15px;font-weight:600;text-align:left;white-space:nowrap;cursor:pointer}
.lib-filter-toggle>svg{flex-shrink:0}
.lib-filter-desk-icon{color:var(--text-2)}
.lib-filter-toggle:focus-visible{outline:2px solid var(--link);outline-offset:2px}
@media (hover:hover) and (pointer:fine){.lib-filter-toggle:hover{background:var(--surface-2)}}
.lib-filter-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.lib-filter-count{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:var(--r-full);background:var(--surface-3);color:var(--text);font-size:12px;font-variant-numeric:tabular-nums}
.lib-filter-chevron{color:var(--text-2);transition:transform .12s ease}
.lib-filter-toggle[aria-expanded="false"] .lib-filter-chevron{transform:rotate(-90deg)}
.lib-filter-body{display:flex;flex-direction:column;gap:12px;min-width:0}
.lib-filter-body[hidden]{display:none}
/* Phones fold the card from its header (chevron); tablet and desktop fold it to the left rail (panel icon). */
@media(max-width:767px){
.lib-filter-desk-icon{display:none}
}
@media(min-width:768px){
.lib-filter-chevron{display:none}
}
.lib-scroll{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;padding:16px 24px 24px}
.lib-scroll>.ui-table-wrap{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.lib-table{min-width:760px}
.lib-table th,.lib-table td{padding-left:8px;padding-right:8px}
.lib-table .lib-col-check{width:44px;padding:0 0 0 8px;text-align:center}
.lib-table .lib-col-actions{text-align:right}
/* Minimum widths, not preferred ones: the table takes its columns' minimum content, so each floor is set on the content.
   The name input, the category stack and the size strip keep their text readable; the table scrolls sideways for the rest. */
.lib-table .lib-cell-stack{min-width:108px}
.lib-table th:nth-child(2),.lib-table .lib-sku{width:145px;max-width:180px;overflow-wrap:anywhere;white-space:normal}
.lib-table .lib-sku .lib-sku-edit{white-space:normal;overflow-wrap:anywhere;max-width:100%}
.lib-table .lib-sku input{width:100%;min-width:0;max-width:100%}
/* Give the size controls the available column width and let rows expand rather than clipping interactive chips. */
.lib-table .lib-col-sizes .lib-chips{flex-wrap:wrap;width:100%;min-width:0;overflow:visible}
.lib-table .lib-col-sizes .lib-chips>*{flex-shrink:0}
.lib-sku{font-weight:600;color:var(--text);white-space:nowrap;font-variant-numeric:tabular-nums}
.lib-name{font-weight:600;color:var(--text);overflow-wrap:break-word}
.lib-cat-inline{display:none;margin-top:4px}
.lib-chips{display:flex;flex-wrap:wrap;gap:6px}
.lib-row-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;white-space:nowrap}
.lib-hit{display:inline-flex;align-items:center;justify-content:center;min-width:var(--hit);min-height:var(--hit);cursor:pointer}
.lib-hit input{margin:0}
.lib-cards{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;overflow-y:auto;overscroll-behavior:contain}
.lib-card{align-items:flex-start;flex-shrink:0}
.lib-card-main{display:flex;flex-direction:column;gap:6px;flex:1;min-width:0}
.lib-card-name{font-size:15px;font-weight:600;line-height:1.3;color:var(--text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.lib-card-ids{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.lib-card-meta{font-size:13px;color:var(--text-2)}
.lib-card-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.lib-card-queue{width:100%}

/* Item modal (ItemModal.jsx) */
.lib-form{display:flex;flex-direction:column;gap:16px;min-width:0}
.lib-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.lib-suggest{margin:0}
.lib-details{padding:0}
.lib-details>summary{min-height:var(--hit)}
.lib-details-body{display:flex;flex-direction:column;gap:16px;padding:4px 16px 16px}

/* Quick search (QuickSearchModal.jsx) */
.lib-qs{display:flex;flex-direction:column;gap:8px;min-width:0}
.lib-qs-bar{display:flex;align-items:center;gap:10px;min-height:var(--hit);padding:0 12px;border:1px solid var(--input-line);border-radius:var(--r-md);background:var(--surface);color:var(--text-2)}
.lib-qs-bar:focus-within{outline:2px solid var(--link);outline-offset:2px}
.lib-qs-input{flex:1;min-width:0;min-height:var(--hit);padding:0;border:0;background:transparent;color:var(--text);font-family:inherit;font-size:16px;font-weight:500}
.lib-qs-input:focus-visible{outline:none}
.lib-qs-hint{margin:0;font-size:13px;color:var(--text-2)}
.lib-qs-results{display:flex;flex-direction:column;gap:6px;max-height:min(420px,50dvh);overflow-y:auto;overscroll-behavior:contain}
.lib-qs-row{display:flex;align-items:center;gap:8px;min-width:0}
.lib-qs-option{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:1;min-width:0;min-height:56px;padding:8px 12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);color:var(--text);cursor:pointer}
.lib-qs-option:focus-visible{outline:2px solid var(--link);outline-offset:2px}
.lib-qs-option[aria-selected="true"]{background:var(--nav-active);border-color:var(--text);box-shadow:inset 3px 0 0 var(--text)}
.lib-qs-main{display:flex;align-items:center;gap:12px;min-width:0}
.lib-qs-preview{position:relative;flex-shrink:0;overflow:hidden}
.lib-qs-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.lib-qs-name{font-size:14px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lib-qs-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--text-2);min-width:0}
.lib-qs-check{flex-shrink:0;color:var(--text);visibility:hidden}
.lib-qs-option[aria-selected="true"] .lib-qs-check{visibility:visible}
.lib-qs-actions{display:flex;align-items:center;flex-shrink:0;gap:6px}

.lib-cell-stack{display:grid;gap:4px;min-width:0}
.lib-col-units{width:84px}
.lib-col-sizes{width:248px;min-width:190px;max-width:260px}
.lib-alert{flex-shrink:0;padding:8px 24px 0}
.lib-size-list{display:flex;flex-direction:column}
.lib-size-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:var(--hit);border-bottom:1px solid var(--border)}
.lib-size-pick{display:flex;align-items:center;gap:8px;flex:1;min-width:0;min-height:var(--hit);font-size:14px;font-weight:600;color:var(--text);cursor:pointer}
.lib-size-pick input{margin:0}
.lib-size-dim{display:block;font-size:13px;font-weight:400;color:var(--text-2)}
.lib-qty{width:88px;flex-shrink:0}
.lib-qty-warn{align-self:start}
.lib-head-line{display:flex;align-items:center;gap:8px;min-width:0}
.lib-head-body{flex:1;min-width:0}
.lib-cat-empty-toggle{display:inline-flex;align-items:center;justify-content:center;min-height:var(--hit);min-width:var(--hit);padding:0 10px;border:1px dashed var(--border);border-radius:var(--r-full);background:transparent;color:var(--text-2);font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}
.lib-cat-empty-toggle:focus-visible{outline:2px solid var(--link);outline-offset:2px}
@media (hover:hover) and (pointer:fine){.lib-cat-empty-toggle:hover{color:var(--text);border-color:var(--border-hover);background:var(--surface-2)}}
.lib-cat-group{display:grid;gap:6px;min-width:0}
.lib-cat-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:var(--hit);padding:0 12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--control);color:var(--text);font-family:inherit;font-size:13px;font-weight:700;text-align:left;cursor:pointer}
.lib-cats[hidden]{display:none}
.lib-sort{display:inline-flex;align-items:center;gap:4px;min-height:var(--hit);padding:0;border:0;background:none;color:inherit;font-family:inherit;font-size:inherit;font-weight:inherit;letter-spacing:inherit;text-transform:inherit;cursor:pointer}
.lib-sort[data-sorted=true]{color:var(--text)}
.lib-shape-glyph{flex-shrink:0;margin-right:4px;vertical-align:-1px;fill:none;stroke:currentColor;stroke-width:1.2}
.lib-chip-pair{display:inline-flex;align-items:center;gap:2px}
.library-size-chip-icon{min-width:var(--hit);padding:0 6px}

/* Breakpoints: 768 px is the phone line (below it the filters stack above the content and phones get cards);
   1280 px is the desktop line (the table drops its Category column below it; the name cell shows it). */
@media(min-width:1280px){
.lib{grid-template-columns:${SKIN_LAYOUT.filterDock} minmax(0,1fr)}
.lib-narrow-only{display:none!important}
}
@media(max-width:1279px){
.lib-col-cat{display:none}
.lib-cat-inline{display:block}
.lib-wide-only{display:none!important}
/* Below desktop the header reads: count and Add item on one row, the other header actions on the next. */
.lib-count{order:1}
.lib-add{order:2}
.lib-actions{order:3;width:100%;margin-left:0}
}
@media(max-width:767px){
.lib{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
.lib-controls{border-right:0;border-bottom:1px solid var(--border);box-sizing:border-box;max-height:28dvh;padding:8px 12px;gap:8px}
.lib-phone-row{display:flex;align-items:flex-end;gap:8px}
.lib-phone-row>.ui-field{flex:1 1 0;min-width:0}
.lib-phone-row>.ui-btn{flex:0 0 auto}
.lib-tabs{display:flex;flex-direction:row;gap:4px;overflow:auto;border-bottom:1px solid var(--border)}
.lib-tabs::-webkit-scrollbar{height:6px}
.lib-tabs>.ui-tab{width:auto;min-width:var(--hit);justify-content:space-between;white-space:nowrap;padding:4px 8px;border-left:0;border-bottom:2px solid transparent}
.lib-tabs>.ui-tab[aria-pressed="true"]{border-bottom-color:var(--text)}
.lib-head{padding:8px 12px;gap:6px}
.lib-scroll{padding:8px 12px}
.lib-alert{padding:8px 12px 0}
.lib-qs-row{flex-wrap:wrap}
.lib-qs-option{flex:1 1 100%}
.lib-qs-actions{width:100%;justify-content:flex-end}
.lib-dock{padding:8px 12px max(8px,env(safe-area-inset-bottom))}
.lib-bulk-sep{display:none}
.lib-bulk-actions{width:100%}
.lib-form-grid{grid-template-columns:minmax(0,1fr)}
}
.lib-sku-edit{max-width:100%;min-width:44px;min-height:var(--hit);overflow-wrap:anywhere;white-space:normal;text-align:left}
/* Filter card: its body folds away. On desktop and tablets the column folds to a rail, and the table takes the room. */
.lib-filter-body{display:flex;flex-direction:column;gap:12px;min-width:0}
.lib-filter-body[hidden]{display:none}
.lib-filter-toggle{display:flex;align-items:center;gap:8px;width:100%;min-width:44px;min-height:44px;padding:8px 10px;border:1px solid var(--input-line);border-radius:var(--r-md);background:var(--surface);color:var(--text);font:inherit;cursor:pointer}
.lib-filter-title{flex:1;min-width:0;text-align:left}
.lib-filter-count{font-size:12px;font-variant-numeric:tabular-nums}
.lib-filter-toggle:focus-visible{outline:2px solid var(--link);outline-offset:2px}
@media(min-width:768px){
.lib{transition:grid-template-columns 200ms ease}
.lib[data-filters-collapsed=true]{grid-template-columns:60px minmax(0,1fr)}
.lib[data-filters-collapsed=true]>.lib-controls{padding:8px 6px}
.lib[data-filters-collapsed=true] .lib-filter-toggle{flex-direction:column;justify-content:center;gap:4px;padding:8px 0}
.lib[data-filters-collapsed=true] .lib-filter-title{display:none}
}
@media(prefers-reduced-motion:reduce){
.lib{transition:none}
}
/* A folded filter card becomes a narrow rail on the left, like the navigation rail: the header keeps the expand
   button and the applied-filter count, and the title stays for screen readers only. Phones stack it, so they keep
   the header-only fold. */
@media(min-width:768px){
.lib[data-filters="collapsed"]{grid-template-columns:60px minmax(0,1fr)}
.lib[data-filters="collapsed"] .lib-controls{padding:8px 6px}
.lib[data-filters="collapsed"] .lib-filter-toggle{flex-direction:column;justify-content:center;gap:6px;width:100%;min-height:64px;padding:8px 0}
.lib[data-filters="collapsed"] .lib-filter-icon{display:none}
.lib[data-filters="collapsed"] .lib-filter-title{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
}
.library-inline-field:hover{border-color:var(--border)!important}
.library-inline-field:focus{border-color:var(--blue)!important;background:var(--control)!important;outline:none}
.library-inline-field{min-height:var(--hit)!important;margin:0!important;padding:8px 6px!important;box-sizing:border-box}
.library-size-chip{min-height:var(--hit);padding:0 10px;border-radius:4px;border:1px solid var(--border);background:transparent;color:var(--muted);font-size:12px;font-weight:600;line-height:1.4;white-space:nowrap}
.library-size-chip[aria-pressed=true]{background:var(--red);border-color:var(--red);color:#FFFFFF}
.library-size-chip:disabled{cursor:default}
/* Resizable Library columns. Keep the scroll inside the table wrapper. */
.lib-table{table-layout:fixed;width:100%;min-width:calc(60px + var(--lib-width-sku,145px) + var(--lib-width-item,250px) + var(--lib-visible-category,var(--lib-width-category,150px)) + var(--lib-visible-units,var(--lib-width-units,84px)) + var(--lib-width-sizes,320px) + var(--lib-width-status,140px) + var(--lib-width-actions,240px))}
.lib-table th:nth-child(2){width:var(--lib-width-sku,145px);max-width:none}
.lib-table th:nth-child(3){width:var(--lib-width-item,250px)}
.lib-table th:nth-child(4){width:var(--lib-width-category,150px)}
.lib-table th:nth-child(5){width:var(--lib-width-units,84px)}
.lib-table th:nth-child(6){width:var(--lib-width-sizes,320px)}
.lib-table th:nth-child(7){width:var(--lib-width-status,140px)}
.lib-table th:nth-child(8){width:var(--lib-width-actions,240px)}
.lib-table .lib-sku{width:auto;max-width:none}
.lib-table .lib-col-sizes{min-width:0;width:auto}
.lib-table th.lib-col-sizes{width:var(--lib-width-sizes,320px)}
.lib-table th:not(.lib-col-check){padding-right:16px}
.lib-table td{overflow-wrap:anywhere}
.lib-table td input:not([type=checkbox]){max-width:100%;box-sizing:border-box}
.lib-table .lib-row-actions{flex-wrap:wrap;white-space:normal}
.lib-column-resize{position:absolute;top:0;right:0;bottom:0;width:12px;cursor:col-resize;touch-action:none;z-index:3}
.lib-column-resize::after{content:"";position:absolute;top:10px;bottom:10px;right:5px;width:2px;background:var(--border)}
.lib-column-resize:hover::after,.lib-column-resize:focus-visible::after{background:var(--text)}
.lib-column-resize:focus-visible{outline:2px solid var(--link);outline-offset:-2px}
.lib-layout-controls{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 24px 0;flex-shrink:0}
.lib-layout-controls>label{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-2)}
.lib-density-select{min-height:var(--hit);padding:0 8px;border:1px solid var(--input-line);border-radius:var(--r-md);background:var(--surface);color:var(--text);font:inherit}
.lib-table[data-density="compact"] td{height:44px;padding-top:4px;padding-bottom:4px}
.lib-table[data-density="standard"] td{height:56px;padding-top:8px;padding-bottom:8px}
.lib-table[data-density="comfortable"] td{height:72px;padding-top:14px;padding-bottom:14px}
@media(max-width:1279px){
.lib-table{min-width:calc(60px + var(--lib-width-sku,145px) + var(--lib-width-item,250px) + var(--lib-visible-units,var(--lib-width-units,84px)) + var(--lib-width-sizes,320px) + var(--lib-width-status,140px) + var(--lib-width-actions,240px))}
}
/* Optional columns retain a compact summary in the equipment cell. */
.lib-table th{box-sizing:border-box}
.lib-table .lib-col-check{width:60px;box-sizing:border-box;padding:0 8px;text-align:center}
.lib-table .lib-col-check .lib-hit{position:relative;width:44px;min-width:44px}
.lib-table[data-hide-category="true"]{--lib-visible-category:0px}
.lib-table[data-hide-units="true"]{--lib-visible-units:0px}
.lib-table[data-hide-category="true"] .lib-col-cat,.lib-table[data-hide-units="true"] .lib-col-units{display:none}
.lib-table[data-hide-category="true"] .lib-cat-inline{display:block}
.lib-inline-units{font-size:12px;color:var(--text-2)}
.lib-columns-menu{position:relative}
.lib-columns-menu>summary{display:flex;align-items:center;min-height:var(--hit);padding:0 12px;border:1px solid var(--input-line);border-radius:var(--r-md);cursor:pointer;background:var(--surface)}
.lib-columns-menu>div{position:absolute;top:100%;right:0;z-index:5;min-width:180px;padding:8px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);box-shadow:var(--card-shadow)}
.lib-columns-menu label{display:flex;align-items:center;gap:8px;min-height:var(--hit);white-space:nowrap}
`;
