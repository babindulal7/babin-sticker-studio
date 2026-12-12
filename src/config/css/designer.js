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
.dsg-size{min-height:56px;gap:8px;padding-right:12px}
.dsg-size-mini{display:block;flex-shrink:0;border:1.5px solid var(--text-2);border-radius:2px}
.dsg-size-text{display:flex;flex-direction:column;align-items:flex-start;gap:4px;flex:1 1 auto;min-width:0}
.dsg-size-name{min-width:0;font-size:13px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
.dsg-size .ui-status{height:22px;padding:0 6px;font-size:12px}
.dsg-colours{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-width:0}
.dsg-colour{min-height:56px;gap:8px;padding:8px 10px 8px 12px}
.dsg-swatch{display:block;flex-shrink:0;width:20px;height:20px;border:1px solid var(--input-line);border-radius:4px}
.dsg-seq{color:var(--text-2);font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dsg-zoom{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dsg-zoom-read{min-width:48px;color:var(--text);font-size:14px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums}
.dsg-actions{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.dsg-actions .ui-btn{width:100%;white-space:normal;text-align:center}
.dsg-reason{margin:0;color:var(--text-2);font-size:13px;line-height:1.4}
.dsg-stage{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:24px;min-width:0;margin:auto}
.dsg-piece{display:grid;flex-shrink:0;justify-items:center;gap:8px}
.dsg-caption{margin:0;color:var(--text-2);font-size:12px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.dsg-sticker{box-shadow:var(--shadow-sticker);outline:1px solid var(--border);outline-offset:0}
.dsg-empty{margin:auto}

/* Settings modal (SettingsModal.jsx) */
.dsg-set{min-width:0;margin:0;padding:12px 16px 16px;border-radius:var(--r-lg)}
.dsg-set-legend{padding:0 6px;color:var(--text);font-size:16px;font-weight:600;line-height:1.3}
.dsg-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;min-width:0}
.dsg-logo-box{display:grid;place-items:center;flex-shrink:0;width:80px;height:80px;overflow:hidden;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface-2)}
.dsg-logo-img{max-width:100%;max-height:100%;object-fit:contain}
.dsg-colour-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-width:0}
.dsg-colour-card{min-height:96px;flex-direction:column;justify-content:center;gap:6px;padding:10px 8px;text-align:center}
.dsg-colour-card[aria-checked="true"]::after{position:absolute;top:8px;right:8px;margin:0}
.dsg-swatch-chip{display:block;width:40px;height:40px;border:1px solid var(--input-line);border-radius:var(--r-sm)}
.dsg-plain-list{margin:4px 0 0;padding:0 0 0 20px;font-size:13px;line-height:1.5}
@media(max-width:767px){
.dsg-section{padding:12px}
.dsg-actions{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.dsg-actions--solo{grid-template-columns:minmax(0,1fr)}
}
`;
