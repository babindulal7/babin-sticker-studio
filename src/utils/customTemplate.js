// Custom label geometry, isolated from the shipped preset catalog.
// Tenths of a mm are encoded losslessly in a stable CSS-safe identifier.
// Custom labels are preview-only: the planner refuses them for print until the geometry proof and printer
// validation are approved (jobPlanner's custom gate, and queueAdd's refusal).
export const isCustomTemplateId = (id) => typeof id === "string" && id.startsWith("custom-");

// Shapes an identifier can carry. A circle's width and height are the same (its diameter).
export const CUSTOM_ID_SHAPES = ["rect", "rounded", "circle", "oval"];
export const CUSTOM_WIDTH_MM = [45, 120];
export const CUSTOM_HEIGHT_MM = [25, 100];
export const CUSTOM_RADIUS_MM = [0, 2];

const isTenth = (n) => Math.abs(n * 10 - Math.round(n * 10)) < 1e-7;

export function customTemplateId(size) {
  const { shape, w, h, radius = 0 } = size || {};
  const bad = (message) => {
    throw Error(message);
  };
  if (!CUSTOM_ID_SHAPES.includes(shape)) {
    bad("Custom labels are rectangles, rounded rectangles, circles or ovals. Cable flags are not yet supported.");
  }
  if (![w, h, radius].every((n) => typeof n === "number" && Number.isFinite(n) && isTenth(n))) {
    bad("Custom sizes use numbers in steps of 0.1 mm.");
  }
  if (w < CUSTOM_WIDTH_MM[0] || w > CUSTOM_WIDTH_MM[1] || h < CUSTOM_HEIGHT_MM[0] || h > CUSTOM_HEIGHT_MM[1]) {
    bad(
      `Custom sizes must be ${CUSTOM_WIDTH_MM[0]}–${CUSTOM_WIDTH_MM[1]} mm wide and ${CUSTOM_HEIGHT_MM[0]}–${CUSTOM_HEIGHT_MM[1]} mm high. Other sizes cannot be checked yet.`
    );
  }
  if (shape === "circle" && w !== h) bad("A circle has one size: its width and height must match.");
  if (shape === "rounded") {
    if (!(radius > 0 && radius <= CUSTOM_RADIUS_MM[1]))
      bad("A rounded rectangle needs a corner radius above 0 up to 2 mm.");
  } else if (radius !== 0) {
    bad("Only a rounded rectangle has rounded corners.");
  }
  return "custom-" + shape + "-" + Math.round(w * 10) + "-" + Math.round(h * 10) + "-" + Math.round(radius * 10);
}

export function parseCustomTemplate(id) {
  const m = typeof id === "string" && /^custom-(rect|rounded|circle|oval)-(\d{3,4})-(\d{3,4})-(\d{1,2})$/.exec(id);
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
    name: shape === "circle" ? "Custom circle" : shape === "oval" ? "Custom oval" : "Custom label",
    size: shape === "circle" ? `${w} mm circle` : `${w} x ${h} mm`,
    bleed: 1,
    safe: h <= 30 ? 2.5 : 4,
    desc: "Preview only for now. Custom sizes cannot be printed yet.",
  };
}

/**
 * Checks typed custom dimensions for the Library editor. Returns { ok, errors, id, geometry }: the same identifier
 * the rules give for the same dimensions, so a label is always the same geometry. A square is a rectangle with
 * equal sides; a circle takes one value (its diameter).
 */
export function customGeometryFor({ shape = "rect", w, h, radius = 0 } = {}) {
  const errors = [];
  const num = (v) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
  const width = num(w);
  const height = shape === "circle" ? width : num(h);
  const corner = num(radius);
  if (!CUSTOM_ID_SHAPES.includes(shape)) errors.push("Choose a shape.");
  if (!Number.isFinite(width))
    errors.push(shape === "circle" ? "Diameter must be a number of mm." : "Width must be a number of mm.");
  if (!Number.isFinite(height)) errors.push("Height must be a number of mm.");
  if (shape === "rounded" && !Number.isFinite(corner)) errors.push("Corner radius must be a number of mm.");
  if (errors.length) return { ok: false, errors, id: null, geometry: null };
  try {
    const id = customTemplateId({ shape, w: width, h: height, radius: shape === "rounded" ? corner : 0 });
    return { ok: true, errors: [], id, geometry: parseCustomTemplate(id) };
  } catch (error) {
    return { ok: false, errors: [error.message], id: null, geometry: null };
  }
}

export const CUSTOM_DESCRIPTOR_VERSION = 2;

/**
 * Versioned custom template descriptor & capability contract for Windows UI and warehouse formats.
 * Preserves 40x40 standard preset (tsq) and never silently substitutes 60x60 or another preset.
 */
export function customTemplateDescriptor(size = {}) {
  const checked = customGeometryFor(size);
  if (!checked.ok) {
    return {
      version: CUSTOM_DESCRIPTOR_VERSION,
      ok: false,
      errors: checked.errors,
      descriptor: null,
    };
  }
  const g = checked.geometry;
  const warnings = [];
  if (g.shape === "rounded" && g.radius > 0) {
    warnings.push("Rounded-corner cutter paths remain candidate-only until physical acceptance.");
  }
  if (g.shape === "circle" || g.shape === "oval") {
    warnings.push("Curved safe area uses inscribed bounds so QR corners stay inside the label.");
  }
  return {
    version: CUSTOM_DESCRIPTOR_VERSION,
    ok: true,
    errors: [],
    descriptor: {
      version: CUSTOM_DESCRIPTOR_VERSION,
      id: g.id,
      shape: g.shape,
      w: g.w,
      h: g.h,
      radius: g.radius,
      bleed: g.bleed,
      safe: g.safe,
      printableCandidate: true,
      productionApproved: false,
      warehouseCapable: g.w >= 60 && g.h >= 30,
      warnings,
    },
  };
}

/**
 * Verify all four corners of every layer stay strictly inside the custom shape's safe area
 * (including circle/oval curves and rounded-rectangle corners).
 */
export function customGeometryWithinBounds(layers, descriptor) {
  if (!Array.isArray(layers) || !descriptor || !Number.isFinite(descriptor.w) || !Number.isFinite(descriptor.h)) {
    return false;
  }
  const { w, h, safe, shape = "rect" } = descriptor;
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(0.5, cx - safe);
  const ry = Math.max(0.5, cy - safe);

  return layers.every((layer) => {
    if (!layer || ![layer.x, layer.y, layer.w, layer.h].every(Number.isFinite) || layer.w <= 0 || layer.h <= 0) {
      return false;
    }
    const corners = [
      [layer.x, layer.y],
      [layer.x + layer.w, layer.y],
      [layer.x, layer.y + layer.h],
      [layer.x + layer.w, layer.y + layer.h],
    ];
    if (shape === "circle" || shape === "oval") {
      return corners.every(([px, py]) => {
        const dx = (px - cx) / rx;
        const dy = (py - cy) / ry;
        return dx * dx + dy * dy <= 1 + 1e-6;
      });
    }
    return corners.every(
      ([px, py]) => px >= safe - 1e-6 && px <= w - safe + 1e-6 && py >= safe - 1e-6 && py <= h - safe + 1e-6
    );
  });
}
