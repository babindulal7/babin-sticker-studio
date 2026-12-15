import { brandingNumberAt, smartStickerLayout } from "./smartStickerLayout.js";

export const SMART_PROOF_STORE = "babin-smart-proof-designs-v1";

export function applySmartOverrides(plan, overrides = {}, inset = 2) {
  const eps = 1e-7;
  const { w, h, shape, radius, layers } = plan;
  const aw = w - 2 * inset,
    ah = h - 2 * inset;
  const curved = shape === "circle" || shape === "oval";
  const corner = shape === "rounded" ? Math.max(0, radius - inset) * (1 - Math.SQRT1_2) : 0;
  const bw = curved ? aw * Math.SQRT1_2 : aw - 2 * corner;
  const bh = curved ? ah * Math.SQRT1_2 : ah - 2 * corner;
  const x0 = (w - bw) / 2,
    y0 = (h - bh) / 2;
  if (
    !overrides ||
    typeof overrides !== "object" ||
    Array.isArray(overrides) ||
    Object.keys(overrides).some((id) => !layers.some((l) => l.id === id))
  )
    throw Error("Unknown layer adjustment.");
  const next = layers.map((l) => {
    const patch = overrides[l.id];
    if (!patch) return { ...l };
    const { x, y, w: width, h: height } = patch;
    if (
      ![x, y, width, height].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0 ||
      x < x0 - eps ||
      y < y0 - eps ||
      x + width > x0 + bw + eps ||
      y + height > y0 + bh + eps
    )
      throw Error("Keep every layer within the safe print area.");
    const ratio = l.id === "logo" ? 600 / 393 : l.id === "qr" ? 1 : null;
    if (ratio !== null && Math.abs(width / height - ratio) > eps)
      throw Error("Keep the original logo and QR proportions.");
    return { ...l, x, y, w: width, h: height };
  });
  for (let i = 0; i < next.length; i++)
    for (const b of next.slice(i + 1)) {
      const a = next[i];
      if (
        Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > eps &&
        Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > eps
      )
        throw Error("Sticker layers cannot overlap.");
    }
  return { ...plan, layers: next };
}

export function layerAdjustment(layer, patch) {
  const next = { x: layer.x, y: layer.y, w: layer.w, h: layer.h, ...patch };
  const ratio = layer.id === "logo" ? 600 / 393 : layer.id === "qr" ? 1 : null;
  if (ratio !== null) {
    if (Object.hasOwn(patch, "w")) next.h = next.w / ratio;
    else if (Object.hasOwn(patch, "h")) next.w = next.h * ratio;
  }
  return next;
}

export function proofPresetList(raw) {
  if (raw == null) return [];
  if (raw.schema !== "babin.smart-proof.v1" || !Array.isArray(raw.presets) || raw.presets.length > 40)
    throw Error("Invalid smart design library.");
  const names = new Set();
  return raw.presets.map((p) => {
    if (typeof p?.title !== "string" || !p.title.trim() || p.title.length > 80 || names.has(p.title.toLowerCase()))
      throw Error("Invalid or duplicate design name.");
    names.add(p.title.toLowerCase());
    const s = p.settings;
    if (
      !s ||
      !["equipment", "branding"].includes(s.mode) ||
      !["rect", "rounded", "circle", "oval"].includes(s.shape) ||
      typeof s.logo !== "boolean" ||
      typeof s.sequence !== "boolean" ||
      ![s.width, s.height].every(
        (v) => typeof v === "string" && v.length <= 12 && v.trim() && Number.isFinite(Number(v))
      ) ||
      Number(s.width) < 10 ||
      Number(s.width) > 120 ||
      (s.shape === "circle" ? Number(s.width) > 100 : Number(s.height) < 8 || Number(s.height) > 100)
    )
      throw Error("Invalid saved design dimensions.");
    for (const [k, max] of [
      ["name", 120],
      ["sku", 80],
      ["qr", 250],
      ["text", 120],
      ["number", 80],
    ])
      if (typeof s[k] !== "string" || s[k].length > max) throw Error("Invalid saved design content.");
    const h = s.shape === "circle" ? Number(s.width) : Number(s.height),
      w = Number(s.width),
      inset = h <= 15 ? 1 : h <= 30 ? 2.5 : 4;
    if (s.sequence && s.mode === "branding") brandingNumberAt(s.number, 0);
    const plan = smartStickerLayout({
      ...s,
      w,
      h,
      inset,
      radius: s.shape === "rounded" ? Math.min(2, w / 2, h / 2) : 0,
    });
    const overrides = p.overrides ?? {};
    applySmartOverrides(plan, overrides, inset);
    return {
      title: p.title,
      settings: {
        mode: s.mode,
        shape: s.shape,
        width: s.width,
        height: s.height,
        logo: s.logo,
        name: s.name,
        sku: s.sku,
        qr: s.qr,
        text: s.text,
        number: s.number,
        sequence: s.sequence,
      },
      overrides: Object.fromEntries(Object.entries(overrides).map(([id, { x, y, w, h }]) => [id, { x, y, w, h }])),
    };
  });
}
