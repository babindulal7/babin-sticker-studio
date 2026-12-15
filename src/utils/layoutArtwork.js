import { validateLayoutDraft, boundDraftText } from "./layoutDraft.js";
import { qrModuleCount } from "./codeGeometry.js";
import { DEFAULT_QR_DESIGN_CONFIG, resolveQrPayload } from "./qrIdentity.js";
import { isOsUnit } from "./osUnitImport.js";
import { emWidth } from "../config/fonts.js";
import { TEMPLATES } from "../config/tokens.js";

export const ARTWORK_TEMPLATE = "t3";
export const ARTWORK_TEMPLATES = Object.freeze(["t3", "t2m", "t2x", "t2l", "tsq"]);
export const artworkTemplateSupported = (id) => ARTWORK_TEMPLATES.includes(id);

/** Map the reusable 70 x 30 mm master into the target safe area, keeping QR square. */
export function artworkGeometry(elements, templateId = ARTWORK_TEMPLATE) {
  if (!artworkTemplateSupported(templateId)) throw Error("Unsupported editable artwork size.");
  const master = snapshotArtwork(elements);
  const target = TEMPLATES[templateId];
  if (templateId === ARTWORK_TEMPLATE) return { layers: master, w: target.w, h: target.h };
  // A right-hand QR can use the upper half of a square rather than being squeezed into a narrow column.
  const code = master.find((layer) => layer.id === "code");
  if (templateId === "tsq" && master.every((layer) => layer.id === "code" || layer.x + layer.w <= code.x)) {
    const safeWidth = target.w - 2 * target.safe;
    const safeHeight = target.h - 2 * target.safe;
    const side = Math.min(safeWidth / 2, Math.min(code.w, code.h) * 0.9);
    const top = target.safe;
    const textTop = top + side + 1;
    const sx = safeWidth / (code.x - 2.5);
    const sy = (safeHeight - side - 1) / 25;
    const layers = master.map((layer) =>
      layer.id === "code"
        ? { ...layer, x: (target.w - side) / 2, y: top, w: side, h: side }
        : {
            ...layer,
            x: target.safe + (layer.x - 2.5) * sx,
            y: textTop + (layer.y - 2.5) * sy,
            w: layer.w * sx,
            h: layer.h * sy,
          }
    );
    return { layers, w: target.w, h: target.h };
  }
  const sx = (target.w - 2 * target.safe) / 65;
  const sy = (target.h - 2 * target.safe) / 25;
  const layers = master.map((layer) => {
    const x = target.safe + (layer.x - 2.5) * sx;
    const y = target.safe + (layer.y - 2.5) * sy;
    const w = layer.w * sx;
    const h = layer.h * sy;
    if (layer.id !== "code") return { ...layer, x, y, w, h };
    const side = Math.min(w, h);
    return { ...layer, x: x + (w - side) / 2, y: y + (h - side) / 2, w: side, h: side };
  });
  return { layers, w: target.w, h: target.h };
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

/** Fit visible text to a physical layer; report rather than silently truncate impossible text. */
export function artworkTextFit(element, item) {
  const text = boundDraftText(element, item);
  const width = Math.max(0.1, element.w - 0.4);
  const requested = element.fontMm ?? 2.5;
  const wrap = (size) => {
    const lines = [];
    let line = "";
    for (const char of text) {
      if (line && emWidth(line + char) * size > width * 0.97) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
    if (line) lines.push(line);
    return lines;
  };
  for (let size = requested; size >= 1.8 - 1e-6; size = Math.max(1.8, size - 0.1)) {
    const lines = wrap(size);
    if (lines.length * size * 1.12 <= element.h && lines.every((line) => emWidth(line) * size <= width)) {
      return { text: lines.join("\n"), size, fits: true };
    }
    if (size === 1.8) break;
  }
  return { text: wrap(1.8).join("\n"), size: 1.8, fits: false };
}

export function artworkPlan(elements, item, settings = null, templateId = ARTWORK_TEMPLATE) {
  const master = snapshotArtwork(elements);
  const { layers, w, h } = artworkGeometry(master, templateId);
  const payload = resolveQrPayload({ item, templateId, settings, qrConfig: DEFAULT_QR_DESIGN_CONFIG });
  const code = layers.find((layer) => layer.id === "code");
  const modules = qrModuleCount(payload, "M");
  const side = Math.min(code.w, code.h);
  const text = Object.fromEntries(
    layers
      .filter((layer) => ["name", "sku", "caption"].includes(layer.id))
      .map((layer) => [layer.id, artworkTextFit(layer, item)])
  );
  return { master, layers, w, h, payload, side, moduleMm: modules ? side / (modules + 8) : 0, text };
}
