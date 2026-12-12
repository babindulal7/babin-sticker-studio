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
.lib-active{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding-bottom:8px;color:var(--text-2);font-size:13px}
.lib-active .ui-chip{min-height:var(--hit);padding:0 12px;font-size:13px}
.lib-scroll{flex:1;min-height:0;display:flex;flex-direction:column;padding:16px 24px 24px}
.lib-scroll>.ui-table-wrap{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.lib-table{min-width:760px}
.lib-table th,.lib-table td{padding-left:12px;padding-right:12px}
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

/* Breakpoints: the table drops Category and Size below the 1280 desktop line; phone (<768) shows cards. */
@media(max-width:1279px){
.lib-col-cat,.lib-col-size{display:none}
.lib-cat-inline{display:block}
.lib-wide-only{display:none!important}
}
@media(min-width:1280px){
.lib-narrow-only{display:none!important}
}
@media(max-width:767px){
.lib-head{padding:12px 12px 0}
.lib-scroll{padding:12px}
.lib-search{flex-basis:100%;max-width:none}
.lib-cat{flex:1 1 100%;min-width:0;max-width:none}
.lib-dock{padding:8px 12px max(8px,env(safe-area-inset-bottom))}
.lib-bulk-sep{display:none}
.lib-bulk-actions{width:100%}
.lib-form-grid{grid-template-columns:minmax(0,1fr)}
}
`;
