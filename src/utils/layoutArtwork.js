import { validateLayoutDraft, boundDraftText } from "./layoutDraft.js";
import { qrModuleCount } from "./codeGeometry.js";
import { DEFAULT_QR_DESIGN_CONFIG, QR_MODES, resolveQrPayload } from "./qrIdentity.js";
import { parseCustomTemplate, isCustomTemplateId } from "./customTemplate.js";
import { isOsUnit } from "./osUnitImport.js";
import { emWidth } from "../config/fonts.js";
import { TEMPLATES, TEMPLATE_IDS } from "../config/tokens.js";

export const ARTWORK_CONTRACT_VERSION = 2;
export const ARTWORK_TEMPLATE = "t3";
export const ARTWORK_TEMPLATES = Object.freeze([...TEMPLATE_IDS]);
export const ARTWORK_EDITABLE_FIELDS = Object.freeze([
  "logo",
  "name",
  "sku",
  "caption",
  "code",
  "serial",
  "phone",
  "website",
]);

export const artworkTemplateSupported = (id) => ARTWORK_TEMPLATES.includes(id);

const LARGER_RECOMMENDATION = Object.freeze({
  t1: "t2",
  tp: "t2",
  t1l: "t2x",
  t2: "t2x",
  tcr: "tsq",
  tov: "t2x",
  tc: "t2m",
  t2l: "t2m",
  t2x: "t3",
  tq: "t3",
  tsq: "t3",
  t2m: "t3",
  t3: "t4",
  t4: null,
});

function resolveTargetTemplate(templateId) {
  if (isCustomTemplateId(templateId)) return parseCustomTemplate(templateId);
  return TEMPLATES[templateId] || null;
}

/**
 * Shared interface contract for Windows/UI consumers: capabilities, safe bounds, supported QR modes,
 * and recommended larger template when a compact size has physical density limits.
 */
export function artworkCapabilities(templateId = ARTWORK_TEMPLATE) {
  const target = resolveTargetTemplate(templateId);
  if (!target) {
    return {
      contractVersion: ARTWORK_CONTRACT_VERSION,
      supported: false,
      templateId,
      w: 0,
      h: 0,
      safe: 0,
      shape: "rect",
      radius: 0,
      editableFields: [],
      qrModes: [],
      textOnlyDefault: false,
      hasFoldLine: false,
      hasPrepFields: false,
      recommendedLargerTemplateId: null,
      warnings: ["Unsupported template identifier."],
    };
  }
  const shape = target.shape || "rect";
  const textOnlyDefault = templateId === "tp" || templateId === "tq";
  const hasFoldLine = templateId === "tc";
  const hasPrepFields = templateId === "tq";
  const warnings = [];
  if (target.h <= 15 || shape === "circle") {
    warnings.push("Compact geometry: use short equipment name or compact QR mode; verify physical scan.");
  }
  return {
    contractVersion: ARTWORK_CONTRACT_VERSION,
    supported: isCustomTemplateId(templateId) ? Boolean(target.custom) : artworkTemplateSupported(templateId),
    templateId: target.id,
    w: target.w,
    h: target.h,
    safe: target.safe,
    shape,
    radius: target.radius ?? 0,
    editableFields: ARTWORK_EDITABLE_FIELDS,
    qrModes: QR_MODES,
    textOnlyDefault,
    hasFoldLine,
    hasPrepFields,
    recommendedLargerTemplateId: LARGER_RECOMMENDATION[templateId] ?? null,
    warnings,
  };
}

/**
 * Migrate legacy 70x30 master arrays or versioned per-size artwork objects into a canonical
 * backward-compatible master array + metadata.
 */
export function migrateArtworkSnapshot(input, templateId = ARTWORK_TEMPLATE) {
  if (Array.isArray(input)) {
    return {
      version: ARTWORK_CONTRACT_VERSION,
      templateId,
      master: snapshotArtwork(input),
      legacy: true,
    };
  }
  if (input && typeof input === "object" && Array.isArray(input.layers)) {
    return {
      version: Number(input.version) || ARTWORK_CONTRACT_VERSION,
      templateId: input.templateId || templateId,
      master: snapshotArtwork(input.layers),
      legacy: false,
    };
  }
  throw Error("Invalid editable label geometry.");
}

function safeBoxForTarget(target) {
  const shape = target.shape || "rect";
  if (shape === "circle") {
    const r = Math.max(2, target.w / 2 - target.safe);
    const side = r * Math.SQRT2;
    return {
      x: (target.w - side) / 2,
      y: (target.h - side) / 2,
      w: side,
      h: side,
    };
  }
  if (shape === "oval") {
    const rx = Math.max(2, target.w / 2 - target.safe);
    const ry = Math.max(2, target.h / 2 - target.safe);
    const boxW = rx * Math.SQRT2;
    const boxH = ry * Math.SQRT2;
    return {
      x: (target.w - boxW) / 2,
      y: (target.h - boxH) / 2,
      w: boxW,
      h: boxH,
    };
  }
  return {
    x: target.safe,
    y: target.safe,
    w: Math.max(2, target.w - 2 * target.safe),
    h: Math.max(2, target.h - 2 * target.safe),
  };
}

/** Map the reusable 70 x 30 mm master into the target safe area, keeping QR square and inside curves. */
export function artworkGeometry(elements, templateId = ARTWORK_TEMPLATE) {
  const target = resolveTargetTemplate(templateId);
  if (!target || (!isCustomTemplateId(templateId) && !artworkTemplateSupported(templateId))) {
    throw Error("Unsupported editable artwork size.");
  }
  const master = snapshotArtwork(Array.isArray(elements) ? elements : elements?.layers);
  if (templateId === ARTWORK_TEMPLATE) return { layers: master, w: target.w, h: target.h };

  const code = master.find((layer) => layer.id === "code");
  const box = safeBoxForTarget(target);

  // Cable flag (tc): fold line at w/2; non-code layers on left panel, QR code on right panel.
  if (templateId === "tc") {
    const panelW = target.w / 2 - 2 * target.safe;
    const leftOriginX = target.safe;
    const rightOriginX = target.w / 2 + target.safe;
    const nonCodeRight = Math.max(leftOriginX + 1, ...master.filter((l) => l.id !== "code").map((l) => l.x + l.w));
    const sx = panelW / Math.max(1, nonCodeRight - 2.5);
    const sy = box.h / 25;
    const side = Math.min(panelW, box.h);
    const layers = master.map((layer) => {
      if (layer.id === "code") {
        return {
          ...layer,
          x: rightOriginX + (panelW - side) / 2,
          y: box.y + (box.h - side) / 2,
          w: side,
          h: side,
        };
      }
      return {
        ...layer,
        x: leftOriginX + (layer.x - 2.5) * sx,
        y: box.y + (layer.y - 2.5) * sy,
        w: layer.w * sx,
        h: layer.h * sy,
      };
    });
    return { layers, w: target.w, h: target.h };
  }

  // Square or circle: a right-hand QR can use the upper half rather than being squeezed into a narrow column.
  if (
    (templateId === "tsq" || target.shape === "circle") &&
    master.every((layer) => layer.id === "code" || layer.x + layer.w <= code.x)
  ) {
    let side = Math.min(box.w * 0.55, Math.min(code.w, code.h) * 0.9, box.h * 0.52);
    // The code gives way to its text: when a text row would be shorter than one line at the minimum readable size,
    // the code shrinks until every row holds its line. Layouts whose rows already fit keep their code size.
    const rowsHold = (s) => {
      const rowScale = Math.max(0.1, (box.h - s - 1) / 25);
      return master.every(
        (layer) => !TEXT_LAYER_IDS.includes(layer.id) || layer.h * rowScale >= ONE_LINE_TEXT_MM - 1e-6
      );
    };
    while (side > 0.1 && !rowsHold(side)) side = Math.round((side - 0.1) * 10) / 10;
    const top = box.y;
    const textTop = top + side + 1;
    const sx = box.w / Math.max(1, code.x - 2.5);
    const sy = Math.max(0.1, (box.h - side - 1) / 25);
    const layers = master.map((layer) => {
      if (layer.id === "code") return { ...layer, x: box.x + (box.w - side) / 2, y: top, w: side, h: side };
      return {
        ...layer,
        x: box.x + (layer.x - 2.5) * sx,
        y: textTop + (layer.y - 2.5) * sy,
        w: layer.w * sx,
        h: layer.h * sy,
      };
    });
    return { layers, w: target.w, h: target.h };
  }

  // Prep check (tq): reserve bottom 5 mm inside safe area for writable signature/date fields.
  const effectiveH = templateId === "tq" ? Math.max(4, box.h - 5) : box.h;
  const sx = box.w / 65;
  const sy = effectiveH / 25;
  const scaled = master.map((layer) => {
    const x = box.x + (layer.x - 2.5) * sx;
    const y = box.y + (layer.y - 2.5) * sy;
    const w = layer.w * sx;
    const h = layer.h * sy;
    if (layer.id !== "code") return { ...layer, x, y, w, h };
    const side = Math.min(w, h);
    return { ...layer, x: x + (w - side) / 2, y: y + (h - side) / 2, w: side, h: side };
  });
  const captionDraft = master.find((layer) => layer.id === "caption");
  return { layers: fitCaption(scaled, box, captionDraft ? captionDraft.h : 0), w: target.w, h: target.h };
}

const ONE_LINE_TEXT_MM = 1.8 * 1.12;
const TEXT_LAYER_IDS = ["name", "sku", "caption"];
const overlapsBox = (a, b) =>
  a.x < b.x + b.w - 1e-9 && a.x + a.w > b.x + 1e-9 && a.y < b.y + b.h - 1e-9 && a.y + a.h > b.y + 1e-9;

// The caption has nothing beside it in the default layout, so a caption that cannot hold its text at the minimum
// readable size takes the full safe width, then its full draft height, when the other layers leave room. Its text
// does not depend on the item, so every item gets the same caption geometry.
function fitCaption(layers, box, fullHeightMm) {
  const index = layers.findIndex((layer) => layer.id === "caption");
  if (index < 0 || artworkTextFit(layers[index], null).fits) return layers;
  const caption = layers[index];
  const others = layers.filter((_, i) => i !== index);
  const bottom = box.y + box.h;
  const tall = Math.max(caption.h, Math.min(fullHeightMm, bottom - caption.y));
  const options = [
    { ...caption, x: box.x, w: box.w },
    { ...caption, x: box.x, w: box.w, h: tall },
    { ...caption, h: tall },
  ];
  for (const candidate of options) {
    const inside =
      candidate.x >= box.x - 1e-9 &&
      candidate.x + candidate.w <= box.x + box.w + 1e-9 &&
      candidate.y + candidate.h <= bottom + 1e-9;
    if (inside && others.every((other) => !overlapsBox(candidate, other)) && artworkTextFit(candidate, null).fits) {
      return layers.map((layer, i) => (i === index ? candidate : layer));
    }
  }
  return layers;
}

/**
 * The master x (or y) that puts a layer's box in the middle of the label under this template's own mapping. Each mapping
 * scales a layer's position and its size by the same factor, so the mapped centre moves by that factor per master
 * millimetre and one measurement gives the exact correction. Null when the layer cannot be measured.
 */
export function centredMasterPosition(elements, templateId, layerId, axis) {
  let geometry;
  try {
    geometry = artworkGeometry(elements, templateId);
  } catch {
    return null;
  }
  const layer = elements.find((e) => e.id === layerId);
  const mapped = geometry.layers.find((l) => l.id === layerId);
  if (!layer || !mapped) return null;
  const pos = axis === "x" ? "x" : "y";
  const size = axis === "x" ? "w" : "h";
  // The cable flag keeps its text on the left panel, so a layer centres on that panel: half the label width.
  const total = axis === "x" ? (templateId === "tc" ? geometry.w / 2 : geometry.w) : geometry.h;
  const scale = mapped[size] / layer[size];
  if (!(scale > 0)) return null;
  return layer[pos] + (total / 2 - (mapped[pos] + mapped[size] / 2)) / scale;
}

/** A smart preset's geometry applied to the current layers: each layer keeps its own text, size and alignment. */
export function mergePresetGeometry(current, presetElements) {
  const byId = new Map(current.map((layer) => [layer.id, layer]));
  return presetElements.map((geometry) => ({ ...(byId.get(geometry.id) || {}), ...geometry }));
}

/** Copy geometry only; sample identity text is never part of a printable layout. */
export function snapshotArtwork(elements) {
  if (!validateLayoutDraft(elements)) throw Error("Invalid editable label geometry.");
  if (elements.some((e) => e.x < 2.5 || e.y < 2.5 || e.x + e.w > 67.5 || e.y + e.h > 27.5)) {
    throw Error("Keep editable layers within the 2.5 mm safe area.");
  }
  return elements.map(({ id, x, y, w, h, locked, text, fontMm, align }) => ({
    id,
    x,
    y,
    w,
    h,
    locked,
    ...(id === "caption" && text !== undefined ? { text } : {}),
    ...(fontMm !== undefined ? { fontMm } : {}),
    ...(align !== undefined ? { align } : {}),
  }));
}

export function artworkItemSupported(item) {
  return Boolean(
    item?.id &&
    String(item.sku ?? "").trim() &&
    String(item.name ?? "").trim() &&
    !item.manual &&
    !isOsUnit(item) &&
    !String(item.serial_number ?? "").trim() &&
    !String(item.contents ?? "").trim() &&
    !String(item.cableLength ?? "").trim()
  );
}

/** Fit visible text to a physical layer; prefer word-boundary wrapping and never silently truncate. */
export function artworkTextFit(element, item) {
  const text = boundDraftText(element, item);
  const width = Math.max(0.1, element.w - 0.4);
  const requested = element.fontMm ?? 2.5;
  const wrap = (size) => {
    const lines = [];
    const words = text.split(/(\s+)/);
    let line = "";
    for (const token of words) {
      if (!token) continue;
      if (emWidth(line + token) * size <= width * 0.97) {
        line += token;
        continue;
      }
      if (line.trim()) {
        lines.push(line.trimEnd());
        line = token.trimStart();
      } else {
        line = token;
      }
      while (emWidth(line) * size > width * 0.97 && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && emWidth(line.slice(0, cut)) * size > width * 0.97) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    if (line.trim()) lines.push(line.trimEnd());
    return lines.length ? lines : [""];
  };
  for (let size = requested; size >= 1.8 - 1e-6; size = Math.max(1.8, size - 0.1)) {
    const lines = wrap(size);
    if (lines.length * size * 1.12 <= element.h && lines.every((line) => emWidth(line) * size <= width)) {
      return { text: lines.join("\n"), size, fits: true, truncated: false };
    }
    if (size === 1.8) break;
  }
  return { text: wrap(1.8).join("\n"), size: 1.8, fits: false, truncated: false };
}

export function artworkPlan(elements, item, settings = null, templateId = ARTWORK_TEMPLATE) {
  const migrated = migrateArtworkSnapshot(elements, templateId);
  const master = migrated.master;
  const { layers, w, h } = artworkGeometry(master, templateId);
  const payload = resolveQrPayload({ item, templateId, settings, qrConfig: DEFAULT_QR_DESIGN_CONFIG });
  const code = layers.find((layer) => layer.id === "code");
  const modules = qrModuleCount(payload, "M");
  const side = Math.min(code.w, code.h);
  const textLayers = layers.filter((layer) => ["name", "sku", "caption"].includes(layer.id));
  const text = Object.fromEntries(textLayers.map((layer) => [layer.id, artworkTextFit(layer, item)]));
  return {
    contractVersion: ARTWORK_CONTRACT_VERSION,
    master,
    layers,
    w,
    h,
    payload,
    side,
    moduleMm: modules ? side / (modules + 8) : 0,
    text,
  };
}

/** Validate editable artwork against a target template and return structured errors/warnings. */
export function validateArtworkForTemplate(elements, item, settings = null, templateId = ARTWORK_TEMPLATE) {
  const caps = artworkCapabilities(templateId);
  if (!caps.supported) {
    return { ok: false, contractVersion: ARTWORK_CONTRACT_VERSION, errors: caps.warnings, warnings: [], plan: null };
  }
  try {
    const plan = artworkPlan(elements, item, settings, templateId);
    const warnings = [...caps.warnings];
    if (plan.moduleMm > 0 && plan.moduleMm < 0.25) {
      warnings.push("QR density is high for this physical size; consider a larger label or shorter URL.");
    }
    if (Object.values(plan.text).some((t) => !t.fits)) {
      warnings.push("Text exceeds layer height at minimum 1.8 mm; recommend larger label or shorter name.");
    }
    return { ok: true, contractVersion: ARTWORK_CONTRACT_VERSION, errors: [], warnings, plan };
  } catch (error) {
    return {
      ok: false,
      contractVersion: ARTWORK_CONTRACT_VERSION,
      errors: [error instanceof Error ? error.message : String(error)],
      warnings: [],
      plan: null,
    };
  }
}
