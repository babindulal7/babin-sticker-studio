// Global reset, focus ring, scrollbars, keyframes and native form-control skins.
// Plain strings only: no `box-sizing`, `display`, `contain` or `transform` on `*`, `div` or `[style]`
// (the offscreen print staging and the sticker proof frames are measured by tests).
export const BASE_CSS = `
html,body,#root{margin:0;height:100%}
html{accent-color:var(--btn-bg)}
body{background:var(--canvas);color:var(--text);font-family:var(--font-ui);font-size:14px;line-height:1.5;-webkit-font-smoothing:antialiased}
button,input,select,textarea,kbd{font-family:inherit}
td,th,time,kbd,output,[data-numeric],.tnum{font-variant-numeric:tabular-nums}
::selection{background:color-mix(in srgb,var(--link) 28%,transparent);color:inherit}
*{scrollbar-width:thin;scrollbar-color:var(--border-hover) transparent}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
input[type=checkbox].sr-only,input[type=radio].sr-only{width:1px;height:1px;border:0;opacity:0}

/* One focus ring everywhere (Skin: 2px --link, 2px offset). Do not set outline:none inline in components. */
:focus-visible{outline:2px solid var(--link);outline-offset:2px}
:focus:not(:focus-visible){outline:none}
input[type=checkbox]:focus-visible,input[type=radio]:focus-visible{outline-color:var(--text)}
.theme-choice:focus-within{outline:2px solid var(--link);outline-offset:2px}

.skip-link{position:absolute;top:-100%;left:16px;z-index:200;padding:12px 16px;background:var(--btn-bg);color:var(--btn-text);font-weight:600;border-radius:var(--r-md);text-decoration:none}
.skip-link:focus{top:12px}

@keyframes spin{to{transform:rotate(360deg)}}
@keyframes fadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes toastIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes overlayIn{from{opacity:0}to{opacity:1}}
@keyframes dialogIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes sheetIn{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}
@keyframes ui-pulse{0%,100%{opacity:1}50%{opacity:.45}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}

/* Checkbox and radio (Skin br-ui4, plus radio). Hit area: wrap in .ui-check (44px) or a 44px label. */
input[type=checkbox],input[type=radio]{appearance:none;-webkit-appearance:none;flex-shrink:0;width:20px;height:20px;margin:0;border:1.5px solid var(--input-line);background:var(--surface);display:inline-grid;place-content:center;cursor:pointer;vertical-align:middle}
input[type=checkbox]{border-radius:5px}
input[type=radio]{border-radius:50%}
input[type=checkbox]:checked,input[type=radio]:checked,input[type=checkbox]:indeterminate{background:var(--btn-bg);border-color:var(--btn-bg)}
input[type=checkbox]:checked::after{content:"";width:10px;height:5px;border:2px solid var(--btn-text);border-top:0;border-right:0;transform:translateY(-1px) rotate(-45deg)}
input[type=radio]:checked::after{content:"";width:8px;height:8px;border-radius:50%;background:var(--btn-text)}
input[type=checkbox]:indeterminate::after{content:"";width:10px;height:2px;background:var(--btn-text)}
input[type=checkbox]:disabled,input[type=radio]:disabled{opacity:.5;cursor:not-allowed}
input[type=range]{accent-color:var(--btn-bg)}

/* LEGACY-SHIM (delete in Phase 3 once no raw inline-styled <button> remains): hover/disabled for buttons that do not use .ui-btn */
button:not(:disabled):not([class*="ui-"]):not([class*="app-"]){cursor:pointer}
button:not(:disabled):not([class*="ui-"]):not([class*="app-"]):hover{filter:brightness(1.06)}
button:disabled:not([class*="ui-"]):not([class*="app-"]){opacity:.55;cursor:not-allowed}

@media (forced-colors:active){.ui-btn,.ui-input,.ui-select,.ui-textarea,.ui-chip,.ui-choice,.ui-card,.ui-status{border-color:ButtonText}.app-nav-item[aria-current="page"]{outline:2px solid Highlight}}
`;
