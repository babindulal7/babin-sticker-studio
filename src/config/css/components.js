// The shared .ui-* kit (DESIGN_PLAN B3). Defined once here; area files may only add area-prefixed classes.
export const COMPONENT_CSS = `
/* ===== buttons ===== */
.ui-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:var(--hit);min-width:var(--hit);padding:0 16px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);color:var(--text);font-family:inherit;font-size:14px;font-weight:600;line-height:1.2;white-space:nowrap;text-decoration:none;cursor:pointer;transition:background-color .12s ease,border-color .12s ease,color .12s ease,opacity .12s ease;-webkit-tap-highlight-color:transparent}
.ui-btn svg{flex-shrink:0}
.ui-btn:active:not(:disabled){opacity:.85}
.ui-btn--sm{padding:0 12px;font-size:13px}
.ui-btn--floor{min-height:var(--hit-floor)}
.ui-btn--tall{min-height:var(--hit-primary);padding:0 20px;font-size:15px}
.ui-btn--block{width:100%}
.ui-btn--icon{padding:0;width:var(--hit)}
.ui-btn-primary{background:var(--btn-bg);border-color:var(--btn-bg);color:var(--btn-text)}
.ui-btn-secondary{background:var(--surface);border-color:var(--border);color:var(--text)}
.ui-btn-selector{background:var(--surface-2);border-color:var(--border);color:var(--text)}
.ui-btn-ghost{background:transparent;border-color:transparent;color:var(--text-2)}
.ui-btn-danger{background:var(--surface);border-color:var(--st-red-bg);color:var(--st-red-fg)}
.ui-btn-danger[data-armed="true"]{background:var(--st-red-bg);border-color:var(--st-red-bg);color:var(--st-red-text)}
.ui-btn:disabled,.ui-btn[aria-disabled="true"]{background:var(--surface-3);border-color:var(--border);color:var(--text-2);cursor:not-allowed}
.ui-btn-ghost:disabled{background:transparent;border-color:transparent;color:var(--disabled)}
@media (hover:hover) and (pointer:fine){
.ui-btn-secondary:not(:disabled):hover,.ui-btn-danger:not(:disabled):not([data-armed="true"]):hover{background:var(--surface-2)}
.ui-btn-selector:not(:disabled):hover{background:var(--surface-3)}
.ui-btn-ghost:not(:disabled):hover{background:var(--surface-2);color:var(--text)}
.ui-btn-primary:not(:disabled):hover{background:var(--btn-bg-hover);border-color:var(--btn-bg-hover)}
}
.ui-spinner{width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin .8s linear infinite;flex-shrink:0}
.ui-link{display:inline-flex;align-items:center;min-height:var(--hit);padding:0 8px;border:0;background:none;color:var(--link);font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;text-decoration:none}
.ui-link:hover{text-decoration:underline}
.ui-link:disabled{color:var(--disabled);cursor:not-allowed;text-decoration:none}
.ui-kbd{display:inline-flex;align-items:center;height:20px;padding:0 6px;border:1px solid var(--border);border-radius:var(--r-xs);background:var(--surface);color:var(--text-2);font-family:inherit;font-size:12px;font-weight:600}

/* ===== fields ===== */
.ui-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.ui-label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--text)}
.ui-req{font-size:12px;font-weight:400;color:var(--text-2)}
.ui-help{margin:0;font-size:13px;line-height:1.4;color:var(--text-2)}
.ui-error{display:flex;align-items:flex-start;gap:6px;margin:0;font-size:13px;font-weight:600;line-height:1.4;color:var(--st-red-fg)}
.ui-error svg{flex-shrink:0;margin-top:2px}
.ui-input,.ui-select,.ui-textarea{box-sizing:border-box;width:100%;min-height:var(--hit);padding:0 12px;border:1px solid var(--input-line);border-radius:var(--r-md);background-color:var(--surface);color:var(--text);font-family:inherit;font-size:15px;line-height:1.3}
.ui-textarea{min-height:88px;padding:10px 12px;resize:vertical}
.ui-input::placeholder,.ui-textarea::placeholder{color:var(--text-2);opacity:1}
.ui-select{appearance:none;-webkit-appearance:none;padding-right:36px;background-image:linear-gradient(45deg,transparent 50%,var(--text-2) 50%),linear-gradient(135deg,var(--text-2) 50%,transparent 50%);background-position:calc(100% - 19px) 50%,calc(100% - 14px) 50%;background-size:5px 5px,5px 5px;background-repeat:no-repeat}
.ui-input[aria-invalid="true"],.ui-select[aria-invalid="true"],.ui-textarea[aria-invalid="true"]{border-color:var(--st-red-bg);box-shadow:0 0 0 1px var(--st-red-bg)}
.ui-input:disabled,.ui-select:disabled,.ui-textarea:disabled{background-color:var(--surface-2);color:var(--text-2);cursor:not-allowed}
.ui-input[type=number]{appearance:textfield;-moz-appearance:textfield}
.ui-input[type=number]::-webkit-inner-spin-button,.ui-input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.ui-input[type=search]::-webkit-search-cancel-button{-webkit-appearance:none}
.ui-input-wrap{position:relative;display:flex;align-items:center;min-width:0}
.ui-input-icon{position:absolute;top:0;bottom:0;display:flex;align-items:center;justify-content:center;width:38px;color:var(--text-2);pointer-events:none}
.ui-input-icon--left{left:0}
.ui-input-icon--right{right:0}
.ui-input-wrap--left .ui-input{padding-left:38px}
.ui-input-wrap--right .ui-input{padding-right:38px}
.ui-search{position:relative;display:flex;align-items:center;min-width:0}
.ui-search>svg{position:absolute;left:12px;color:var(--text-2);pointer-events:none}
.ui-search .ui-input{padding-left:38px;padding-right:44px}
.ui-search-clear{position:absolute;right:0;display:flex;align-items:center;justify-content:center;width:var(--hit);height:var(--hit);border:0;border-radius:var(--r-md);background:none;color:var(--text-2);cursor:pointer}
.ui-check{display:flex;align-items:center;gap:10px;min-height:var(--hit);font-size:14px;line-height:1.4;cursor:pointer}
.ui-check input{margin:0}
.ui-qty{display:inline-flex;align-items:stretch}
.ui-qty>button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:var(--hit);min-height:var(--hit);border:1px solid var(--input-line);background:var(--surface);color:var(--text);font-size:20px;line-height:1;cursor:pointer}
.ui-qty>button:first-child{border-radius:var(--r-md) 0 0 var(--r-md);border-right-width:0}
.ui-qty>button:last-child{border-radius:0 var(--r-md) var(--r-md) 0;border-left-width:0}
.ui-qty>button:not(:disabled):not([aria-disabled="true"]){cursor:pointer}
.ui-qty>button:not(:disabled):not([aria-disabled="true"]):hover{filter:brightness(1.06)}
.ui-qty>button:disabled,.ui-qty>button[aria-disabled="true"]{background:var(--surface-3);color:var(--disabled);cursor:not-allowed;opacity:.55}
.ui-qty>input{box-sizing:border-box;width:64px;min-height:var(--hit);border:1px solid var(--input-line);border-radius:0;background:var(--surface);color:var(--text);text-align:center;font-family:inherit;font-size:16px;font-weight:700}
@media(max-width:767px){.ui-input,.ui-select,.ui-textarea{font-size:16px}}

/* ===== chips, choice cards, segmented, tabs, badges ===== */
.ui-chip{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;flex-shrink:0;min-height:var(--hit);padding:0 14px;border:1px solid var(--border);border-radius:var(--r-full);background:var(--surface);color:var(--text-2);font-family:inherit;font-size:13px;font-weight:600;white-space:nowrap;cursor:pointer;transition:background-color .16s ease,border-color .16s ease,box-shadow .16s ease,color .16s ease}
.ui-chip .ui-n{font-weight:600;color:var(--text-2);font-variant-numeric:tabular-nums;transition:color .16s ease}
.ui-chip[aria-pressed="true"],.ui-chip[aria-checked="true"],.ui-chip[aria-current="true"]{background:var(--nav-active);border-color:var(--text);box-shadow:inset 0 0 0 1px var(--text);color:var(--text)}
.ui-chip[aria-pressed="true"] .ui-n,.ui-chip[aria-checked="true"] .ui-n,.ui-chip[aria-current="true"] .ui-n{color:var(--text)}
.ui-filter-chip{display:inline-flex;align-items:center;min-height:var(--hit);padding:0;border:0;background:none;cursor:pointer}
.ui-filter-chip>span{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface-2);color:var(--text);font-size:13px;font-weight:500}
.ui-choice{box-sizing:border-box;position:relative;display:flex;align-items:center;gap:10px;width:100%;min-height:56px;padding:8px 12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);color:var(--text);font-family:inherit;font-size:14px;font-weight:600;text-align:left;cursor:pointer;transition:background-color .16s ease,border-color .16s ease,box-shadow .16s ease,color .16s ease}
.ui-choice::after{content:"";flex-shrink:0;margin-left:auto;width:5px;height:10px;border:solid var(--text);border-width:0 2px 2px 0;opacity:0;transform:rotate(45deg) scale(.65);transition:opacity .16s ease,transform .18s cubic-bezier(.22,1,.36,1)}
.ui-choice[aria-pressed="true"],.ui-choice[aria-checked="true"]{background:var(--surface-2);border-color:var(--text);box-shadow:inset 0 0 0 1px var(--text)}
.ui-choice[aria-pressed="true"]::after,.ui-choice[aria-checked="true"]::after{opacity:1;transform:rotate(45deg) scale(1)}
.ui-choice-sub{display:block;font-size:12px;font-weight:400;color:var(--text-2)}
.ui-seg{display:flex;flex-wrap:wrap;gap:8px}
.ui-seg>button{box-sizing:border-box;min-height:var(--hit);padding:0 12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);color:var(--text-2);font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background-color .16s ease,border-color .16s ease,color .16s ease}
.ui-seg>button[aria-pressed="true"]{background:var(--btn-bg);border-color:transparent;color:var(--btn-text)}
.ui-tabs{display:flex;align-items:center;gap:4px;overflow-x:auto;border-bottom:1px solid var(--border);scrollbar-width:none}
.ui-tabs::-webkit-scrollbar{display:none}
.ui-tabs[data-fade-end="true"]{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent)}
.ui-tab{font-weight:600;box-sizing:border-box;display:inline-flex;align-items:center;gap:8px;flex-shrink:0;min-height:var(--hit);min-width:var(--hit);padding:0 12px;border:0;border-bottom:2px solid transparent;background:none;color:var(--text-2);font-family:inherit;font-size:14px;font-weight:600;white-space:nowrap;cursor:pointer;transition:border-color .16s ease,color .16s ease,background-color .16s ease}
.ui-tab .ui-n{font-size:13px;color:var(--text-2);font-variant-numeric:tabular-nums}
.ui-tab[aria-pressed="true"],.ui-tab[aria-selected="true"],.ui-tab[aria-current="true"]{border-bottom-color:var(--text);color:var(--text);font-weight:600}
.ui-tab[data-tone="red"]{color:var(--st-red-fg)}
.ui-badge{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:var(--r-full);background:var(--surface-3);color:var(--text);font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}
.ui-badge--brand{background:var(--red);color:var(--on-accent)}
.ui-badge--blue{background:var(--st-blue-bg);color:var(--st-blue-text)}

/* ===== status chip: icon + word + tone (never colour alone) ===== */
.ui-status{--st-tint:var(--tint-gray);--st-fg:var(--text-2);--st-solid:var(--st-gray-bg);--st-solid-text:var(--st-gray-text);display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 8px;border:1px solid color-mix(in srgb,var(--st-fg) 30%,transparent);border-radius:var(--r-sm);background:var(--st-tint);color:var(--st-fg);font-size:13px;font-weight:600;line-height:1;white-space:nowrap;user-select:none}
.ui-status svg{width:14px;height:14px;flex-shrink:0}
.ui-status--blue{--st-tint:var(--tint-blue);--st-fg:var(--st-blue-fg);--st-solid:var(--st-blue-bg);--st-solid-text:var(--st-blue-text)}
.ui-status--green{--st-tint:var(--tint-green);--st-fg:var(--st-green-fg);--st-solid:var(--st-green-bg);--st-solid-text:var(--st-green-text)}
.ui-status--amber{--st-tint:var(--tint-amber);--st-fg:var(--st-amber-fg);--st-solid:var(--st-yellow-bg);--st-solid-text:var(--st-yellow-text)}
.ui-status--orange{--st-tint:var(--tint-amber);--st-fg:var(--st-orange-fg);--st-solid:var(--st-orange-bg);--st-solid-text:var(--st-orange-text)}
.ui-status--red{--st-tint:var(--tint-red);--st-fg:var(--st-red-fg);--st-solid:var(--st-red-bg);--st-solid-text:var(--st-red-text)}
.ui-status--dim{--st-tint:var(--surface-2);--st-fg:var(--text-2)}
.ui-status--solid{border-color:transparent;background:var(--st-solid);color:var(--st-solid-text)}

/* ===== equipment type badge (Icons.jsx; --tb is the category colour, grey when neutral) ===== */
.ui-typebadge{display:inline-flex;align-items:center;gap:6px;max-width:100%;min-width:0;padding:3px 8px;border:1px solid color-mix(in srgb,var(--tb,var(--text-2)) 40%,transparent);border-radius:var(--r-sm);background:var(--wash)}
.ui-typebadge--compact{padding:2px 7px}
.ui-typebadge--neutral{border-color:var(--border)}
.ui-typebadge-icon{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--tb,var(--text-2))}
.ui-typebadge-label{min-width:0;overflow:hidden;color:var(--text);font-size:12px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}

/* ===== cards, row cards, accordions ===== */
.ui-card{box-sizing:border-box;min-width:0;background:var(--surface);border:1px solid var(--border);border-radius:var(--r-lg);box-shadow:var(--card-shadow);transition:border-color .16s ease,box-shadow .16s ease,background-color .16s ease}
.ui-card--pad{padding:16px}
.ui-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--border)}
.ui-card-title{margin:0;min-width:0;font-size:16px;font-weight:600;line-height:1.3}
.ui-card-count{font-size:14px;font-weight:500;color:var(--text-2);font-variant-numeric:tabular-nums}
.ui-card-body{padding:16px}
details.ui-card>summary{display:flex;align-items:center;gap:8px;min-height:var(--hit);padding:0 16px;font-size:15px;font-weight:600;list-style:none;cursor:pointer}
details.ui-card>summary::-webkit-details-marker{display:none}
/* Closed disclosure bodies must not occupy layout or expose phantom hit targets. */
.app-main details:not([open])>:not(summary),.ui-modal details:not([open])>:not(summary){display:none}
details.ui-card>summary::after{content:"";margin-left:auto;width:8px;height:8px;border:solid var(--text-2);border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .15s}
details.ui-card[open]>summary{border-bottom:1px solid var(--border)}
details.ui-card[open]>summary::after{transform:rotate(-135deg)}
.ui-rowcard{position:relative;box-sizing:border-box;display:flex;align-items:flex-start;gap:12px;min-height:56px;padding:12px;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface)}
.ui-rowcard[data-selected="true"]{background:var(--tint-blue);border-color:color-mix(in srgb,var(--link) 40%,transparent)}
.ui-rowcard[data-attn="true"]{border-left:3px solid var(--st-red-bg)}
/* Display density applies to list cards only, not the print preview or physical labels. */
.ui-row-density{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;color:var(--text-2)}
[data-row-density="compact"] :is(.prt-row,.imp-job,.prod-label-card){padding:8px;gap:6px}
[data-row-density="standard"] :is(.prt-row,.imp-job,.prod-label-card){padding:12px;gap:8px}
[data-row-density="comfortable"] :is(.prt-row,.imp-job,.prod-label-card){padding:16px;gap:12px}
.prt-queue[data-row-density="compact"]{gap:4px}
.prt-queue[data-row-density="comfortable"]{gap:12px}

/* ===== table (real <table>; e2e requires <tr> rows on desktop) ===== */
.ui-table-wrap{overflow:auto;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface);box-shadow:var(--card-shadow)}
.ui-table{width:100%;border-collapse:separate;border-spacing:0;font-size:14px;text-align:left}
.ui-table th{position:sticky;top:0;z-index:2;height:44px;padding:0 16px;border-bottom:1px solid var(--border);background:var(--surface);color:var(--text-2);font-size:13px;font-weight:600;white-space:nowrap}
.ui-table td{height:56px;padding:8px 16px;border-bottom:1px solid var(--border);vertical-align:middle;min-width:0}
.ui-table tbody tr:last-child td{border-bottom:0}
.ui-table .num{text-align:right;white-space:nowrap}
.ui-table tr[data-selected="true"] td{background:var(--tint-blue)}
.ui-table[data-density="compact"] td{height:44px}
@media (hover:hover) and (pointer:fine){.ui-table tbody tr:hover td{background:var(--surface-2)}.ui-table tbody tr[data-selected="true"]:hover td{background:var(--tint-blue)}}

/* ===== modal / bottom sheet (Modal.jsx), drawer ===== */
.ui-modal-overlay{position:fixed;inset:0;z-index:var(--z-modal);display:flex;align-items:center;justify-content:center;padding:16px;background:var(--backdrop);animation:overlayIn .12s ease}
.ui-modal{box-sizing:border-box;display:flex;flex-direction:column;width:100%;max-width:560px;max-height:90dvh;border:1px solid var(--border);border-radius:var(--r-xl);background:var(--surface);color:var(--text);box-shadow:var(--shadow-pop);animation:dialogIn .16s ease}
.ui-modal:focus{outline:none}
.ui-modal--sm{max-width:420px}
.ui-modal--lg{max-width:720px}
.ui-modal--xl{max-width:960px}
.ui-modal--full{max-width:90vw}
.ui-modal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--border)}
.ui-modal-title{margin:0;font-size:18px;font-weight:600;line-height:1.3}
.ui-modal-desc{margin:2px 0 0;font-size:13px;color:var(--text-2)}
.ui-modal-body{flex:1;min-height:0;padding:16px;overflow-y:auto;overscroll-behavior:contain}
.ui-confirm-text{margin:0;font-size:14px;line-height:1.6;color:var(--text)}
.ui-modal-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:12px;padding:12px 16px max(12px,env(safe-area-inset-bottom));border-top:1px solid var(--border)}
.ui-drawer{box-sizing:border-box;display:flex;flex-direction:column;width:420px;max-width:100%;height:100%;margin-left:auto;border-left:1px solid var(--border);background:var(--surface);animation:dialogIn .16s ease}
@media(max-width:767px){
.ui-modal-overlay{align-items:flex-end;padding:0}
.ui-modal,.ui-drawer{width:100%;max-width:none;height:auto;max-height:92dvh;margin:0;border:0;border-top:1px solid var(--border);border-radius:var(--r-xl) var(--r-xl) 0 0;animation:sheetIn .2s ease}
.ui-modal::before{content:"";align-self:center;flex-shrink:0;width:40px;height:4px;margin:8px 0 0;border-radius:2px;background:var(--border)}
.ui-modal-foot{flex-direction:column-reverse;align-items:stretch}
.ui-modal-foot .ui-btn{width:100%}
}

/* ===== menu (Menu.jsx) ===== */
.ui-menu{position:relative;display:inline-block}
.ui-menu-list{position:absolute;right:0;top:calc(100% + 4px);z-index:var(--z-menu);min-width:220px;max-width:min(320px,calc(100vw - 24px));padding:4px 0;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);box-shadow:var(--shadow-pop)}
.ui-menu-list[data-align="left"]{left:0;right:auto}
.ui-menu-group{padding:8px 12px 4px;font-size:12px;font-weight:600;color:var(--text-2)}
.ui-menu-sep{height:1px;margin:4px 0;background:var(--border)}
.ui-menu-item{display:flex;align-items:center;gap:10px;width:100%;min-height:var(--hit);padding:0 12px;border:0;background:none;color:var(--text);font-family:inherit;font-size:14px;text-align:left;cursor:pointer}
.ui-menu-item:focus-visible{outline-offset:-2px}
.ui-menu-item--danger{color:var(--st-red-fg)}
.ui-menu-item:disabled{color:var(--disabled);cursor:not-allowed}
@media (hover:hover) and (pointer:fine){.ui-menu-item:hover:not(:disabled){background:var(--surface-2)}}
@media(max-width:767px){.ui-menu-list{position:fixed;left:12px;right:12px;top:auto;bottom:calc(var(--tabbar-h) + 12px);max-width:none;max-height:60dvh;overflow-y:auto}}

/* ===== feedback: alert, empty, skeleton, toast ===== */
.ui-alert{--tone:var(--st-red-bg);--tone-fg:var(--st-red-fg);box-sizing:border-box;display:flex;align-items:flex-start;gap:10px;padding:12px;border:1px solid var(--tone);border-left-width:4px;border-radius:var(--r-md);background:color-mix(in srgb,var(--tone) 7%,var(--surface));color:var(--text);font-size:14px;line-height:1.45}
.ui-alert>svg{flex-shrink:0;margin-top:2px;color:var(--tone-fg)}
.ui-alert-body{flex:1;min-width:0;overflow-wrap:anywhere}
.ui-alert-title{display:block;font-weight:600;color:var(--tone-fg)}
.ui-alert-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.ui-alert--warn{--tone:var(--st-orange-bg);--tone-fg:var(--st-orange-fg)}
.ui-alert--info{--tone:var(--st-blue-bg);--tone-fg:var(--st-blue-fg)}
.ui-alert--ok{--tone:var(--st-green-bg);--tone-fg:var(--st-green-fg)}
.ui-empty{display:flex;flex-direction:column;align-items:center;gap:12px;padding:40px 16px;text-align:center;color:var(--text-2)}
.ui-empty-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--surface-2);color:var(--text-2)}
.ui-empty-title{margin:0;font-size:16px;font-weight:600;color:var(--text)}
.ui-empty-text{margin:0;max-width:44ch;font-size:14px}
.ui-empty-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.ui-skeleton{border-radius:var(--r-sm);background:var(--surface-3);animation:ui-pulse 1.4s ease-in-out infinite}
.ui-skeleton-stack{display:flex;flex-direction:column}
@media(prefers-reduced-motion:reduce){.ui-skeleton{animation:none}}
.app-toast-region{position:fixed;left:var(--side-w);right:0;bottom:calc(var(--tabbar-h) + 16px + env(safe-area-inset-bottom));z-index:var(--z-toast);display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 24px;pointer-events:none}
.app-toast{pointer-events:none;box-sizing:border-box;display:flex;align-items:flex-start;gap:10px;min-width:260px;max-width:min(440px,100%);padding:10px 4px 10px 14px;border-radius:var(--r-md);background:var(--btn-bg);color:var(--btn-text);font-size:14px;font-weight:600;line-height:1.45;box-shadow:var(--shadow-pop);animation:toastIn .22s ease-out}
.app-toast-error{border:1px solid var(--st-red-bg);border-left-width:4px;background:var(--surface);color:var(--text)}
.app-toast-error .app-toast-icon{color:var(--st-red-fg)}
.app-toast-success{border:1px solid var(--st-green-fg);background:var(--tint-green);color:var(--text)}
.app-toast-icon{flex-shrink:0;margin-top:2px}
.app-toast-text{flex:1;min-width:0;padding-top:1px;overflow-wrap:anywhere}
/* The toast body does not take clicks: a toast over the bottom action bar must not block the button under it.
   Only its own Dismiss and action buttons are live. */
.app-toast-close{pointer-events:auto;display:flex;flex-shrink:0;align-items:center;justify-content:center;width:var(--hit);height:var(--hit);margin:-10px 0;border:0;border-radius:var(--r-md);background:transparent;color:inherit;opacity:.8;cursor:pointer}
.app-toast-close:hover{opacity:1}
.app-toast-action{pointer-events:auto;box-sizing:border-box;flex-shrink:0;min-height:var(--hit);padding:0 12px;border:1px solid currentColor;border-radius:var(--r-md);background:transparent;color:inherit;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;margin:-10px 0}
@media(max-width:767px){.app-toast-region{left:0;padding:0 12px}.app-toast{min-width:0;max-width:none;width:100%}}

/* ===== layout helpers ===== */
.ui-actionbar,.studio-action-bar{box-sizing:border-box;flex-shrink:0;display:flex;flex-direction:column;gap:8px;padding:12px 16px max(12px,env(safe-area-inset-bottom));border-top:1px solid var(--border);background:var(--surface)}
.ui-actionbar-info{font-size:13px;font-weight:600;line-height:1.4;color:var(--text);overflow-wrap:anywhere}
.ui-actionbar-row{display:flex;align-items:stretch;gap:8px}
.ui-actionbar--page{position:sticky;bottom:0;z-index:var(--z-bar);box-shadow:0 -4px 16px rgba(0,0,0,.06)}
.ui-page{flex:1;min-width:0;min-height:0;overflow-y:auto;scrollbar-gutter:stable;padding:20px 24px}
.ui-page-inner{display:flex;flex-direction:column;gap:16px;max-width:var(--page-max,1040px);margin:0 auto}
@media(max-width:767px){.ui-page{padding:16px}}
.ui-steps{display:flex;flex-wrap:wrap;align-items:center;gap:8px 4px;margin:0;padding:0;list-style:none;font-size:13px}
.ui-steps li{display:flex;align-items:center;gap:8px;color:var(--text-2)}
.ui-steps li+li::before{content:"";width:20px;height:1px;margin-right:4px;background:var(--border)}
.ui-step-n{display:grid;place-items:center;width:24px;height:24px;border:1px solid var(--border);border-radius:50%;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}
.ui-steps li[aria-current="step"]{color:var(--text);font-weight:600}
.ui-steps li[aria-current="step"] .ui-step-n{border-color:var(--btn-bg);background:var(--btn-bg);color:var(--btn-text)}
.ui-steps li[data-done="true"] .ui-step-n{border-color:var(--st-green-bg);background:var(--st-green-bg);color:var(--st-green-text)}
.ui-dropzone{display:flex;flex-direction:column;align-items:center;gap:8px;padding:40px 24px;border:2px dashed var(--input-line);border-radius:var(--r-xl);background:var(--surface);text-align:center;cursor:pointer;transition:border-color .12s ease,background-color .12s ease}
.ui-dropzone[data-drag="true"]{border-color:var(--link);background:var(--tint-blue)}
/* Ported from the pre-restyle stylesheet: layout for the feature areas these classes belong to. */
.studio-settings-layout{display:grid;grid-template-columns:150px minmax(0,1fr);min-height:0;flex:1;overflow:auto}
.studio-settings-tabs{display:flex;flex-direction:column;gap:5px;padding:12px 10px;background:var(--bg-subtle);border-right:1px solid var(--border);overflow:auto}
.studio-settings-tabs>button{width:100%;text-align:left;border:1px solid transparent!important;border-radius:6px;min-height:36px}
.studio-settings-tabs>button[aria-selected=true]{border-color:var(--border)!important;background:var(--control)!important;color:var(--text)!important}
.studio-settings-content{min-width:0;min-height:0;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:16px}
.studio-modal-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.studio-modal-grid input,.studio-modal-grid select{min-width:0;max-width:100%;box-sizing:border-box}
`;
