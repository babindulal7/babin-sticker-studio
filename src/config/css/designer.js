// Designer area CSS (.dsg-*). Owner: the Designer implementer (DESIGN_PLAN section D2).
// The legacy .studio-* rules below keep the old inline-styled view looking right until it is migrated;
// the owner deletes whatever they replace.
export const DESIGNER_CSS = `
.studio-section{min-width:0;padding:16px;border-bottom:1px solid var(--border)}
.studio-section-title{margin:0 0 12px;color:var(--text);font-size:16px;font-weight:600;line-height:1.3}
.studio-size-grid{display:grid!important;grid-template-columns:minmax(0,1fr);gap:8px!important}
.studio-size-grid>button{white-space:normal!important;min-height:var(--hit);text-align:left}
.studio-size-grid>select{width:100%;min-height:var(--hit)}
.studio-control-group{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
@media(max-width:767px){.studio-size-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.studio-section{padding:12px}}
`;
