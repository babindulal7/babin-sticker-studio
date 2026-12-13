// Experimental custom geometry, isolated from the shipped preset catalog.
// Tenths of a mm are encoded losslessly in a stable CSS-safe identifier.
// The supported proof subset is deliberately conservative; no cable flag output yet.
export const isCustomTemplateId = (id) => typeof id === "string" && id.startsWith("custom-");
export function customTemplateId(size) {
  const { shape, w, h, radius = 0 } = size || {};
  if (
    !["rect", "rounded"].includes(shape) ||
    ![w, h, radius].every(
      (n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n * 10 - Math.round(n * 10)) < 1e-7
    ) ||
    w < 45 ||
    w > 120 ||
    h < 25 ||
    h > 100 ||
    radius < 0 ||
    radius > 2 ||
    (shape === "rect" ? radius !== 0 : radius <= 0)
  )
    throw Error(
      "Geometry proof supports 45–120 mm width, 25–100 mm height, 0.1 mm increments and rounded corners up to 2 mm. Cable flags are not yet supported."
    );
  return "custom-" + shape + "-" + Math.round(w * 10) + "-" + Math.round(h * 10) + "-" + Math.round(radius * 10);
}
export function parseCustomTemplate(id) {
  const m = typeof id === "string" && /^custom-(rect|rounded)-(\d{3,4})-(\d{3,4})-(\d{1,2})$/.exec(id);
  if (!m) return null;
  const shape = m[1],
    w = Number(m[2]) / 10,
    h = Number(m[3]) / 10,
    radius = Number(m[4]) / 10;
  try {
    if (customTemplateId({ shape, w, h, radius }) !== id) return null;
  } catch {
    return null;
  }
  return {
    id,
    shape,
    w,
    h,
    radius,
    custom: true,
    name: "Custom geometry proof",
    size: w + " x " + h + " mm",
    bleed: 1,
    safe: h <= 30 ? 2.5 : 4,
    desc: "Experimental custom label — output not enabled",
  };
}
