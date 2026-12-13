// Library area CSS (.lib-*). Owner: the Library implementer (DESIGN_PLAN section D1).
// Shared rules come from components.js (.ui-*); this file only adds Library-specific layout.
export const LIBRARY_CSS = `
.lib{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;overflow:hidden;background:var(--canvas)}
.lib-head{display:flex;flex-direction:column;gap:8px;flex-shrink:0;padding:16px 24px 0;border-bottom:1px solid var(--border);background:var(--surface)}
.lib-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-height:var(--hit)}
.lib-count{margin:0 auto 0 0;color:var(--text-2);font-size:14px;font-variant-numeric:tabular-nums}
.lib-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-left:auto}
.lib-bulk{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-height:var(--hit);padding:4px 0}
.lib-bulk-count{margin:0 auto 0 0;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.lib-bulk-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.lib-bulk-sep{display:inline-block;width:1px;height:28px;margin:0 4px;background:var(--border)}
.lib-dock{flex-shrink:0;padding:8px 24px;border-top:1px solid var(--border);background:var(--surface)}
.lib-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.lib-search{flex:1 1 240px;max-width:420px}
.lib-cat{flex:0 1 240px;min-width:160px}
.lib-cats{display:flex;align-items:center;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;padding-bottom:4px}
.lib-active{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding-bottom:8px;color:var(--text-2);font-size:13px}
.lib-active .ui-chip{min-height:var(--hit);padding:0 12px;font-size:13px}
.lib-scroll{flex:1;min-height:0;display:flex;flex-direction:column;padding:16px 24px 24px}
.lib-scroll>.ui-table-wrap{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.lib-table{min-width:760px}
.lib-table th,.lib-table td{padding-left:8px;padding-right:8px}
.lib-table .lib-col-check{width:44px;padding:0 0 0 8px;text-align:center}
.lib-table .lib-col-actions{text-align:right}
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
.lib-card-meta{font-size:13px;color:var(--text-2)}
.lib-card-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.lib-card-queue{flex:1 1 100%}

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
.lib-col-sizes{min-width:200px}
.lib-alert{flex-shrink:0;padding:8px 24px 0}
.lib-size-list{display:flex;flex-direction:column}
.lib-size-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:var(--hit);border-bottom:1px solid var(--border)}
.lib-size-pick{display:flex;align-items:center;gap:8px;flex:1;min-width:0;min-height:var(--hit);font-size:14px;font-weight:600;color:var(--text);cursor:pointer}
.lib-size-pick input{margin:0}
.lib-size-dim{display:block;font-size:13px;font-weight:400;color:var(--text-2)}
.lib-qty{width:88px;flex-shrink:0}

/* Breakpoints: the table drops Category below the 1280 desktop line (its name cell shows it); phone (<768) shows cards. */
@media(max-width:1279px){
.lib-col-cat{display:none}
.lib-cat-inline{display:block}
.lib-wide-only{display:none!important}
}
@media(min-width:1280px){
.lib-narrow-only{display:none!important}
}
@media(max-width:767px){
.lib-head{padding:12px 12px 0}
.lib-scroll{padding:12px}
.lib-alert{padding:8px 12px 0}
.lib-qs-row{flex-wrap:wrap}
.lib-qs-option{flex:1 1 100%}
.lib-qs-actions{width:100%;justify-content:flex-end}
.lib-search{flex-basis:100%;max-width:none}
.lib-cat{flex:1 1 100%;min-width:0;max-width:none}
.lib-dock{padding:8px 12px max(8px,env(safe-area-inset-bottom))}
.lib-bulk-sep{display:none}
.lib-bulk-actions{width:100%}
.lib-form-grid{grid-template-columns:minmax(0,1fr)}
}
/* Ported from the pre-restyle stylesheet: layout for the feature areas these classes belong to. */
.library-batch-layout{display:grid;grid-template-columns:minmax(260px,320px) minmax(0,1fr);flex:1;min-height:0;overflow:hidden}.library-batch-panel{background:var(--surface);border-right:1px solid var(--border);min-height:0;overflow:auto;padding:12px;box-sizing:border-box}.library-list-content{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}.library-batch-panel input[type=number]{width:64px;max-width:100%;box-sizing:border-box}.library-batch-panel button{min-height:36px}.library-batch-panel select{max-width:100%}.library-batch-panel input,.library-batch-panel select{background:var(--control);color:var(--text);border:1px solid var(--border);border-radius:4px;padding:5px}@media(max-width:640px){.library-batch-layout{grid-template-columns:1fr;grid-template-rows:minmax(100px,48%) minmax(0,1fr)}.library-batch-panel{border-right:0;border-bottom:1px solid var(--border)}}
.library-inline-field:hover{border-color:var(--border)!important}
.library-inline-field:focus{border-color:var(--blue)!important;background:var(--control)!important;outline:none}
.library-inline-field{min-height:var(--hit)!important;margin:0!important;padding:8px 6px!important;box-sizing:border-box}
.library-size-chip{min-height:var(--hit);padding:0 10px;border-radius:4px;border:1px solid var(--border);background:transparent;color:var(--muted);font-size:12px;font-weight:600;line-height:1.4;white-space:nowrap}
.library-size-chip[aria-pressed=true]{background:var(--red);border-color:var(--red);color:#FFFFFF}
.library-size-chip:disabled{cursor:default}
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
.studio-library-toggle{display:none}
@media(max-width:900px) and (min-width:641px){.studio-library{grid-template-columns:205px minmax(0,1fr)}.studio-library[data-batch=true]{grid-template-columns:260px minmax(0,1fr)}.studio-import-layout{grid-template-columns:minmax(220px,38%) minmax(0,1fr)}}
@media(max-width:640px){.studio-library,.studio-library[data-batch=true]{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}.studio-library-sidebar{border-right:0;border-bottom:1px solid var(--border);max-height:44dvh}.studio-library-toggle{display:flex;justify-content:space-between;align-items:center;min-height:36px;padding:6px 12px;border:0;background:var(--control);color:var(--text);font-weight:650}.studio-library[data-filters=false][data-batch=false] .studio-library-filters{display:none}.studio-category-list{grid-template-columns:repeat(2,minmax(0,1fr))}.studio-category-list>div{grid-column:1/-1}.studio-library-summary{padding:8px 12px}.studio-settings-layout{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.studio-settings-tabs{flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid var(--border);padding:6px}.studio-settings-tabs>button{width:auto;flex:1;min-height:40px;text-align:center}.studio-settings-content{padding:12px}.studio-modal-grid{grid-template-columns:minmax(0,1fr)}.studio-import-layout{grid-template-columns:1fr;gap:10px}}
`;
