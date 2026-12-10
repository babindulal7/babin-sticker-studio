export function clampZoom(value, maxZoom = 2.5) {
  return Number.isFinite(value) ? Math.max(0.05, Math.min(maxZoom, value)) : 1;
}
export function fitZoom({ width, height, baseWidth, baseHeight, extraHeight = 0, maxZoom = 2.5 }) {
  if (
    ![width, height, baseWidth, baseHeight, extraHeight, maxZoom].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    baseWidth <= 0 ||
    baseHeight <= 0
  )
    return null;
  return clampZoom(
    Math.min((width * 0.96) / baseWidth, Math.max(0, height * 0.96 - extraHeight) / baseHeight),
    maxZoom
  );
}
export function contentViewport(el, style) {
  const px = (k) => parseFloat(style[k]) || 0;
  return {
    width: el.clientWidth - px("paddingLeft") - px("paddingRight"),
    height: el.clientHeight - px("paddingTop") - px("paddingBottom"),
  };
}
export function previewShortcut(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || (e.shiftKey && e.key !== "+")) return null;
  if (e.target?.closest?.("input,textarea,select,button,a,[contenteditable=true]")) return null;
  return (
    { "+": "in", "=": "in", "-": "out", 0: "reset", f: "fit", F: "fit", PageUp: "prev", PageDown: "next" }[e.key] ||
    null
  );
}
