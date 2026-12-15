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

export const SMART_PROOF_SCHEMA = "babin.smart-proof.v1";

function normalizeRadius(s, w, h) {
  if (s.shape !== "rounded") return 0;
  const maxR = Math.min(2, w / 2, h / 2);
  if (s.radius === undefined || s.radius === null || s.radius === "") return maxR;
  const r = Number(s.radius);
  if (!Number.isFinite(r) || r <= 0 || r > maxR) throw Error("Invalid rounded corner radius.");
  return r;
}

function normalizeFontMm(s) {
  if (s.fontMm === undefined || s.fontMm === null || s.fontMm === "") return 5;
  const f = Number(s.fontMm);
  if (!Number.isFinite(f) || f < 2 || f > 12) throw Error("Font size must be 2–12 mm.");
  return f;
}

export function proofPresetList(raw) {
  if (raw == null) return [];
  if (raw.schema !== SMART_PROOF_SCHEMA || !Array.isArray(raw.presets) || raw.presets.length > 40)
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
    const radius = normalizeRadius(s, w, h);
    const fontMm = normalizeFontMm(s);
    if (s.sequence && s.mode === "branding") brandingNumberAt(s.number, 0);
    const plan = smartStickerLayout({ ...s, w, h, inset, radius });
    const overrides = p.overrides ?? {};
    applySmartOverrides(plan, overrides, inset);
    const version = Number.isInteger(p.version) && p.version >= 1 ? p.version : null;
    const settingsOut = {
      mode: s.mode,
      shape: s.shape,
      width: s.width,
      height: s.height,
      ...(s.radius !== undefined ? { radius: s.shape === "rounded" ? String(radius) : "0" } : {}),
      ...(s.fontMm !== undefined ? { fontMm: String(fontMm) } : {}),
      logo: s.logo,
      name: s.name,
      sku: s.sku,
      qr: s.qr,
      text: s.text,
      number: s.number,
      sequence: s.sequence,
    };
    return {
      title: p.title.trim(),
      ...(version != null ? { version } : {}),
      settings: settingsOut,
      overrides: Object.fromEntries(Object.entries(overrides).map(([id, { x, y, w, h }]) => [id, { x, y, w, h }])),
    };
  });
}

export function saveSmartPreset(
  raw,
  { title, settings, overrides = {}, overwrite = false, expectedVersion = null } = {}
) {
  const cleanTitle = String(title ?? "").trim();
  if (!cleanTitle) throw Error("Enter a design name.");
  const list = proofPresetList(raw);
  const existingIndex = list.findIndex((p) => p.title.toLowerCase() === cleanTitle.toLowerCase());
  if (existingIndex >= 0) {
    if (!overwrite) throw Error("A design with this name already exists.");
    const current = list[existingIndex];
    const currentVersion = current.version ?? 1;
    if (expectedVersion != null && currentVersion !== expectedVersion) {
      throw Error("Design was modified elsewhere; reload before saving.");
    }
    const updated = { title: cleanTitle, version: currentVersion + 1, settings, overrides };
    const next = proofPresetList({
      schema: SMART_PROOF_SCHEMA,
      presets: list.map((item, i) => (i === existingIndex ? updated : item)),
    });
    return { schema: SMART_PROOF_SCHEMA, presets: next };
  }
  const next = proofPresetList({
    schema: SMART_PROOF_SCHEMA,
    presets: [...list, { title: cleanTitle, version: 1, settings, overrides }],
  });
  return { schema: SMART_PROOF_SCHEMA, presets: next };
}

export function deleteSmartPreset(raw, title) {
  const cleanTitle = String(title ?? "")
    .trim()
    .toLowerCase();
  const list = proofPresetList(raw);
  const next = list.filter((p) => p.title.toLowerCase() !== cleanTitle);
  if (next.length === list.length) throw Error("Saved design not found.");
  return { schema: SMART_PROOF_SCHEMA, presets: next };
}

export function exportSmartPresetsJson(presets) {
  const validated = proofPresetList({ schema: SMART_PROOF_SCHEMA, presets });
  return JSON.stringify({ schema: SMART_PROOF_SCHEMA, presets: validated }, null, 2);
}

export function importSmartPresetsJson(rawExisting, incomingText, { strategy = "skip" } = {}) {
  if (typeof incomingText !== "string" || !incomingText.trim() || incomingText.length > 256000) {
    throw Error("Invalid smart design import file.");
  }
  let parsed;
  try {
    parsed = JSON.parse(incomingText);
  } catch {
    throw Error("Smart design import file is not valid JSON.");
  }
  const existing = proofPresetList(rawExisting);
  const incoming = proofPresetList(parsed);
  const byName = new Set(existing.map((p) => p.title.toLowerCase()));
  const merged = [...existing];
  let added = 0;
  let skipped = 0;
  for (const preset of incoming) {
    if (!byName.has(preset.title.toLowerCase())) {
      merged.push(preset);
      byName.add(preset.title.toLowerCase());
      added++;
    } else if (strategy === "rename") {
      let suffix = 2;
      let candidate = `${preset.title} (${suffix})`;
      while (byName.has(candidate.toLowerCase())) {
        suffix++;
        candidate = `${preset.title} (${suffix})`;
      }
      merged.push({ ...preset, title: candidate, version: 1 });
      byName.add(candidate.toLowerCase());
      added++;
    } else {
      skipped++;
    }
  }
  const validated = proofPresetList({ schema: SMART_PROOF_SCHEMA, presets: merged });
  return { store: { schema: SMART_PROOF_SCHEMA, presets: validated }, added, skipped };
}
