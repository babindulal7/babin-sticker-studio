// Import, Job history and Verify area CSS (.imp-*). Owner: the Import implementer (DESIGN_PLAN section D4).
// Shared rules (buttons, fields, status chips, tables, alerts, steps, dropzone) live in components.js as .ui-*.
// This file only adds what these three screens need; every colour is a Skin token.
export const IMPORT_CSS = `
.imp-inner{--page-max:860px}
.imp-title{margin:0;font-size:18px;font-weight:600;line-height:1.3}
.imp-lede{margin:0;max-width:64ch;font-size:14px;line-height:1.5;color:var(--text-2)}
.imp-stack{display:flex;flex-direction:column;gap:16px;min-width:0}
.imp-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.imp-line{margin:0;font-size:13px;line-height:1.5;color:var(--text);overflow-wrap:anywhere}
.imp-line--strong{font-size:14px;font-weight:600}
.imp-line--muted{color:var(--text-2)}
.imp-heading{margin:0;font-size:13px;font-weight:600;color:var(--text-2)}
.imp-reason{margin:0;font-size:13px;line-height:1.4;color:var(--text-2)}
.imp-check-list{display:grid;gap:2px;min-width:0}

/* ----- upload step ----- */
.imp-dropzone-icon{color:var(--text-2)}
.imp-dropzone[data-drag="true"] .imp-dropzone-icon{color:var(--link)}
.imp-dropzone-title{margin:0;font-size:16px;font-weight:600;color:var(--text);overflow-wrap:anywhere}
.imp-dropzone-hint{margin:0;font-size:13px;color:var(--text-2)}
.imp-library{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:16px}
.imp-library-text{min-width:0;display:grid;gap:2px}
.imp-group{display:grid;gap:12px;min-width:0}
.imp-group-title{margin:0;font-size:16px;font-weight:600;line-height:1.3}
.imp-source{min-width:0}
.imp-source-body{display:grid;gap:12px;padding:16px;min-width:0}
.imp-source-title{margin:0;font-size:16px;font-weight:600;line-height:1.3}
.imp-source-lede{margin:0;font-size:13px;line-height:1.5;color:var(--text-2)}
.imp-file{position:relative;display:inline-flex;align-items:center;justify-content:center;max-width:100%;cursor:pointer}
.imp-file:focus-within{outline:2px solid var(--link);outline-offset:2px}
.imp-file[data-busy="true"]{opacity:.55;cursor:not-allowed}
.imp-list{margin:0;padding-left:20px;max-height:160px;overflow-y:auto;font-size:14px;line-height:1.6;overflow-wrap:anywhere}

/* ----- map step ----- */
.imp-sample{font-size:13px;color:var(--text-2);overflow-wrap:anywhere}
.imp-map-cards{display:grid;gap:8px;min-width:0}
.imp-map-card{display:grid;gap:8px;min-width:0;padding:12px;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface)}
.imp-map-card-name{font-size:15px;font-weight:600;overflow-wrap:anywhere}

/* ----- preview step ----- */
.imp-tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;min-width:0}
.imp-tile{min-width:0;padding:12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface)}
.imp-tile-label{font-size:13px;font-weight:600;color:var(--text-2)}
.imp-tile-value{margin-top:2px;font-size:22px;font-weight:700;line-height:1.2;color:var(--text);font-variant-numeric:tabular-nums}
.imp-tile[data-tone="green"]{background:var(--tint-green)}
.imp-tile[data-tone="green"] .imp-tile-value{color:var(--st-green-fg)}
.imp-tile[data-tone="blue"]{background:var(--tint-blue)}
.imp-tile[data-tone="blue"] .imp-tile-value{color:var(--st-blue-fg)}
.imp-tile[data-tone="red"]{background:var(--tint-red);border-color:var(--st-red-bg)}
.imp-tile[data-tone="red"] .imp-tile-label,.imp-tile[data-tone="red"] .imp-tile-value{color:var(--st-red-fg)}
.imp-table-scroll{max-height:460px}
.imp-filters{align-items:center}
.imp-filters>.ui-select{width:auto;min-width:160px}
.imp-filters>.ui-input{flex:1 1 220px;width:auto;min-width:0}
.imp-table td,.imp-table th{vertical-align:middle}
.imp-table tr[data-off="true"] td{background:var(--surface-2);color:var(--text-2)}
.imp-check-hit{display:flex;align-items:center;justify-content:center;width:44px;min-height:44px;cursor:pointer}
.imp-sku{font-weight:600;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.imp-diff{display:grid;gap:2px;min-width:0;font-size:13px;color:var(--text-2)}
.imp-diff-item{color:var(--st-blue-fg);overflow-wrap:anywhere}
.imp-note{display:flex;align-items:flex-start;gap:6px;font-size:13px;line-height:1.4;min-width:0;overflow-wrap:anywhere}
.imp-note svg{flex-shrink:0;margin-top:2px}
.imp-note--warn{color:var(--st-amber-fg)}
.imp-note--ok{color:var(--st-green-fg)}
.imp-note--error{color:var(--st-red-fg);font-weight:600}
.imp-footer-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.imp-footer-cta{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;margin-left:auto}

/* ----- catalog preview (details) ----- */
.imp-catalog-summary{display:flex;align-items:center;min-width:0;font-size:15px;font-weight:600}
.imp-detail{display:grid;gap:8px;padding-top:12px;border-top:1px solid var(--border);min-width:0}
.imp-micro{font-size:12px;font-weight:700}
.imp-paper{box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;gap:6px;width:100%;padding:10px;background:var(--paper-bg);color:var(--paper-text);border:1px solid var(--paper-border);overflow-wrap:anywhere}
.imp-stage{max-width:100%;padding:4px 0;overflow-x:auto}

/* ----- job history ----- */
.imp-filter{width:100%}
.imp-job{display:grid;gap:8px;min-width:0;padding:12px;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface)}
.imp-job-head{display:grid;gap:4px;min-width:0}
.imp-job-title{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.imp-job-id{margin:0;font-size:14px;font-weight:700;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.imp-job-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.imp-form{display:grid;gap:8px;min-width:0;padding:12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface-2)}
.imp-form-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.imp-form-row>.ui-input{flex:1 1 200px;width:auto;min-width:0}
.imp-receipt{display:grid;gap:8px;min-width:0}
.imp-awaiting{display:grid;gap:8px;min-width:0;padding:12px;border-color:var(--st-yellow-bg);max-height:360px;overflow-y:auto}
.imp-notice{display:grid;gap:6px;min-width:0;padding:12px;border-color:var(--st-blue-bg)}

/* ----- scan check (Verify) ----- */
.imp-scan{display:grid;gap:12px;min-width:0;font-size:14px}
.imp-scan-status{display:grid;gap:8px;min-width:0}
.imp-progress{height:10px;overflow:hidden;border-radius:var(--r-full);background:var(--surface-3)}
.imp-progress-bar{display:block;height:100%;background:var(--st-green-bg);transition:width .12s ease}
.imp-banner{align-items:center;min-height:56px;font-size:15px}
.imp-banner .ui-alert-title{font-size:16px}
.imp-entry{display:flex;align-items:flex-end;gap:8px;min-width:0}
.imp-entry>.ui-field{flex:1 1 0;min-width:0}
.imp-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.imp-table-wrap{max-height:320px}
.imp-sticky{position:sticky;left:0;z-index:1;background:var(--surface);min-width:112px}
.ui-table th.imp-sticky{z-index:3}
.imp-sku-link{max-width:100%;overflow-wrap:anywhere;text-align:left}
.imp-num{text-align:right;font-variant-numeric:tabular-nums}
.imp-details{min-width:0;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface)}
.imp-details>summary{display:flex;align-items:center;min-height:44px;padding:0 12px;font-size:14px;font-weight:600;cursor:pointer;list-style:none}
.imp-details>summary::-webkit-details-marker{display:none}
.imp-details[open]>summary{border-bottom:1px solid var(--border)}
.imp-details-body{display:grid;gap:4px;padding:8px 12px;min-width:0;overflow-wrap:anywhere}
@media(min-width:768px) and (max-width:1279px){
.imp-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:767px){
.imp-tiles{display:flex;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:4px}
.imp-tile{flex:0 0 132px;scroll-snap-align:start}
/* Import preview (.imp-table): hide Category only, column 5 in ImportView.jsx. Print Status (column 6) stays. */
.imp-table th:nth-child(5),.imp-table td:nth-child(5){display:none}
/* Scan check (.imp-table-wrap): hide the count columns that carry .imp-opt on phones. Status stays. */
.imp-table-wrap .imp-opt{display:none}
.imp-entry{flex-wrap:wrap}
.imp-entry>.ui-field{flex-basis:100%}
}
/* Desktop: SKU, Status and Expected fit the narrow scan panel; Passed and Size scroll sideways inside it. */
.imp-table-wrap .ui-table th,.imp-table-wrap .ui-table td{padding-inline:8px}
.imp-table-wrap .imp-sticky{min-width:88px}
.imp-table-wrap .imp-sku-link{padding-inline:0}
.imp-table-wrap .ui-status{padding-inline:6px;gap:4px}
/* Ported from the pre-restyle stylesheet: layout for the feature areas these classes belong to. */
.studio-import-layout{display:grid;grid-template-columns:minmax(240px,320px) minmax(0,1fr);gap:16px;align-items:start;max-width:1120px;margin:0 auto}
.studio-import-methods{padding:12px;background:var(--surface);border:1px solid var(--border);border-radius:8px;min-width:0}
.studio-import-content{min-width:0;display:flex;flex-direction:column;gap:12px}
.studio-import-title{font-size:15px;margin-bottom:8px}
.imp-legacy{padding:14px;border:1px solid var(--border);background:var(--surface);border-radius:var(--r-lg);margin-bottom:12px}
.imp-legacy-summary{font-weight:700;cursor:pointer;min-height:var(--hit);display:flex;align-items:center}
.imp-legacy-note{margin:0 0 10px;font-size:13px;color:var(--text-2)}
.imp-legacy-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.imp-legacy-label{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--text-2);min-height:var(--hit)}
.imp-legacy-pick{flex:1 1 220px;flex-wrap:wrap;min-width:0;max-width:100%}
.imp-legacy-file{box-sizing:border-box;flex:1 1 180px;width:100%;min-width:0;max-width:100%;min-height:var(--hit);font-size:13px;color:var(--text)}
.imp-legacy-stack{display:grid;gap:8px;margin-top:10px;min-width:0}
.imp-legacy-template{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;min-width:0}
.imp-legacy-template .imp-legacy-width{width:88px;flex:0 0 auto}
.imp-legacy-template .imp-legacy-target{width:auto;min-width:200px;max-width:100%;flex:1 1 200px}
.imp-legacy-muted{color:var(--text-2);font-size:13px}
.imp-legacy-hint{margin:0;font-size:12px;color:var(--text-2)}
.imp-legacy-list{max-height:230px;overflow:auto;border:1px solid var(--border);border-radius:var(--r-md);padding:8px;font-size:13px;line-height:1.45;overflow-wrap:anywhere}
.imp-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start;min-width:0}
.imp-main,.imp-sources{min-width:0}
.imp-main{display:flex;flex-direction:column;gap:12px}
@media(min-width:768px){.imp-layout{grid-template-columns:minmax(240px,300px) minmax(0,1fr)}.imp-sources{grid-column:1;grid-row:1}.imp-main{grid-column:2;grid-row:1}}
/* Import table layout preferences affect display only. */
.imp-layout-controls{display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap}
.imp-layout-controls>label{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-2)}
.imp-adjustable-table{table-layout:fixed}
.imp-adjustable-table th{box-sizing:border-box;padding-right:20px;white-space:normal;overflow-wrap:anywhere}
.imp-adjustable-table td{overflow-wrap:anywhere}
.imp-adjustable-table .ui-input,.imp-adjustable-table .ui-select{max-width:100%;min-width:0;box-sizing:border-box}
.imp-adjustable-table[data-density="compact"] td{height:44px;padding-top:4px;padding-bottom:4px}
.imp-adjustable-table[data-density="standard"] td{height:56px;padding-top:8px;padding-bottom:8px}
.imp-adjustable-table[data-density="comfortable"] td{height:72px;padding-top:14px;padding-bottom:14px}
`;
