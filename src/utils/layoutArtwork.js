import { validateLayoutDraft, boundDraftText } from "./layoutDraft.js";
import { qrModuleCount } from "./codeGeometry.js";
import { DEFAULT_QR_DESIGN_CONFIG, resolveQrPayload } from "./qrIdentity.js";
import { isOsUnit } from "./osUnitImport.js";
import { emWidth } from "../config/fonts.js";

export const ARTWORK_TEMPLATE = "t3";

/** Copy geometry only; sample identity text is never part of a printable layout. */
export function snapshotArtwork(elements) {
  if (!validateLayoutDraft(elements)) throw Error("Invalid editable label geometry.");
  if (elements.some((e) => e.x < 2.5 || e.y < 2.5 || e.x + e.w > 67.5 || e.y + e.h > 27.5))
    throw Error("Keep editable layers within the 2.5 mm safe area.");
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

export function artworkPlan(elements, item, settings = null) {
  const layers = snapshotArtwork(elements);
  const payload = resolveQrPayload({
    item,
    templateId: ARTWORK_TEMPLATE,
    settings,
    qrConfig: DEFAULT_QR_DESIGN_CONFIG,
  });
  const code = layers.find((layer) => layer.id === "code");
  const modules = qrModuleCount(payload, "M");
  const side = Math.min(code.w, code.h);
  const text = Object.fromEntries(
    layers
      .filter((layer) => ["name", "sku", "caption"].includes(layer.id))
      .map((layer) => [layer.id, artworkTextFit(layer, item)])
  );
  return { layers, payload, side, moduleMm: modules ? side / (modules + 8) : 0, text };
}
