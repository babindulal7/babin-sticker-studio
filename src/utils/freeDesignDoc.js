// ST-22 / ST-26: Versioned, independent Free Design document schema, validation,
// sanitization, coordinate transforms, explicit resize policy, and preflight checks.

import { FREE_MIN_BAR_MM, freeBarcodeGeometry, freeBarcodeMinWidthMm, qrModulesFor } from "./freeDesignCodes.js";

export const DESIGN_SCHEMA_VERSION = 1;
export const DEFAULT_FREE_SIZE_MM = Object.freeze({ widthMm: 40, heightMm: 40 });

export const FREE_SHAPES = Object.freeze(["rect", "rounded", "ellipse", "path"]);
export const LAYER_TYPES = Object.freeze([
  "text",
  "shape",
  "path",
  "image",
  "logo",
  "icon",
  "qr",
  "barcode",
  "variable",
  "group",
]);
export const SHAPE_KINDS = Object.freeze(["rect", "rounded", "ellipse", "triangle", "polygon", "line", "arrow"]);
export const RESIZE_POLICIES = Object.freeze(["scale", "preserve", "manual"]);

export const CATEGORY_ICON_NAMES = Object.freeze([
  "Camera",
  "Lens",
  "Lighting",
  "Grip",
  "Audio",
  "Wireless",
  "Battery / Power",
  "Monitor",
  "Accessories",
  "Cable",
  "Other",
]);

export const BRAND_KIT = Object.freeze({
  brandName: "Babin Rentals",
  colors: Object.freeze([
    { name: "Studio Ink", hex: "#0F172A" },
    { name: "Paper White", hex: "#FFFFFF" },
    { name: "Cinema Slate", hex: "#334155" },
    { name: "Signal Amber", hex: "#D97706" },
    { name: "Alert Red", hex: "#DC2626" },
    { name: "Rental Cobalt", hex: "#1D4ED8" },
    { name: "Safe Green", hex: "#15803D" },
    { name: "Warm Sand", hex: "#F8FAFC" },
  ]),
  fonts: Object.freeze([
    {
      label: "Atkinson Hyperlegible",
      value: "'Atkinson Hyperlegible Next', 'Noto Sans Devanagari', 'Noto Sans', system-ui, sans-serif",
    },
    { label: "Clean Sans", value: "'Noto Sans', 'Noto Sans Devanagari', system-ui, sans-serif" },
    { label: "Technical Mono", value: "ui-monospace, 'SFMono-Regular', Menlo, monospace" },
    { label: "Editorial Serif", value: "Georgia, 'Times New Roman', serif" },
  ]),
  logoVariants: Object.freeze([
    { id: "white", label: "Official White (on Dark)", variant: "white", bgHint: "#0F172A" },
    { id: "dark", label: "Official Dark (on Paper)", variant: "dark", bgHint: "#FFFFFF" },
  ]),
});

export const MIN_DIM_MM = 8;
export const MAX_DIM_MM = 500;
export const MAX_LAYERS = 150;
export const MAX_PATH_LENGTH = 4096;
export const MAX_PATH_COMMANDS = 256;

let _idCounter = 0;
export function makeDesignId(prefix = "fd") {
  _idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${_idCounter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const roundMm = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function mmToPx(mm, pxPerMm = 3.7795275591) {
  return (Number(mm) || 0) * pxPerMm;
}

export function pxToMm(px, pxPerMm = 3.7795275591) {
  return pxPerMm > 0 ? (Number(px) || 0) / pxPerMm : 0;
}

/** Exact pixel count at target DPI (e.g. 40 mm at 300 DPI => 472 px). */
export function mmToDpiPx(mm, dpi = 300) {
  return Math.max(1, Math.round(((Number(mm) || 0) / 25.4) * dpi));
}

export function sanitizeSvgMarkup(raw) {
  if (typeof raw !== "string") return "";
  let s = raw;
  s = s.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(
    /(?:xlink:)?href\s*=\s*("(?:\s*javascript:|\s*https?:)[^"]*"|'(?:\s*javascript:|\s*https?:)[^']*')/gi,
    ""
  );
  s = s.replace(/url\(\s*['"]?\s*https?:[^)]+\)/gi, "none");
  return s.trim();
}

export function isSafePathData(d) {
  if (typeof d !== "string") return false;
  const trimmed = d.trim();
  if (!trimmed || trimmed.length > MAX_PATH_LENGTH) return false;
  if (!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/.test(trimmed)) return false;
  const commands = trimmed.match(/[MmLlHhVvCcSsQqTtAaZz]/g) || [];
  return commands.length > 0 && commands.length <= MAX_PATH_COMMANDS;
}

export function createLayer(type, overrides = {}) {
  const safeType = LAYER_TYPES.includes(type) ? type : "text";
  const base = {
    id: overrides.id || makeDesignId("lyr"),
    type: safeType,
    name: overrides.name || `${safeType[0].toUpperCase()}${safeType.slice(1)}`,
    xMm: roundMm(overrides.xMm ?? 4),
    yMm: roundMm(overrides.yMm ?? 4),
    widthMm: roundMm(overrides.widthMm ?? 18),
    heightMm: roundMm(overrides.heightMm ?? 8),
    rotationDeg: Number.isFinite(Number(overrides.rotationDeg)) ? Number(overrides.rotationDeg) : 0,
    opacity: Number.isFinite(Number(overrides.opacity)) ? Math.min(1, Math.max(0, Number(overrides.opacity))) : 1,
    visible: overrides.visible !== false,
    locked: Boolean(overrides.locked),
    flipX: Boolean(overrides.flipX),
    flipY: Boolean(overrides.flipY),
    lockAspect: Boolean(overrides.lockAspect),
    groupId: overrides.groupId || null,
  };

  switch (safeType) {
    case "text":
      return {
        ...base,
        text: overrides.text ?? "Babin Rentals",
        fontFamily:
          overrides.fontFamily ||
          "'Atkinson Hyperlegible Next', 'Noto Sans Devanagari', 'Noto Sans', system-ui, sans-serif",
        fontSizePt: Number(overrides.fontSizePt) || 9,
        fontWeight: Number(overrides.fontWeight) || 700,
        italic: Boolean(overrides.italic),
        color: overrides.color || "#111827",
        align: overrides.align || "left",
        lineHeight: Number(overrides.lineHeight) || 1.2,
        letterSpacing: Number(overrides.letterSpacing) || 0,
        autoFit: Boolean(overrides.autoFit),
      };
    case "variable":
      return {
        ...base,
        token: overrides.token || "{{sku}}",
        text: overrides.text ?? "{{sku}}",
        fontFamily:
          overrides.fontFamily ||
          "'Atkinson Hyperlegible Next', 'Noto Sans Devanagari', 'Noto Sans', system-ui, sans-serif",
        fontSizePt: Number(overrides.fontSizePt) || 8.5,
        fontWeight: Number(overrides.fontWeight) || 700,
        italic: Boolean(overrides.italic),
        color: overrides.color || "#111827",
        align: overrides.align || "left",
        lineHeight: Number(overrides.lineHeight) || 1.2,
        letterSpacing: Number(overrides.letterSpacing) || 0,
        autoFit: overrides.autoFit !== false,
      };
    case "shape":
      return {
        ...base,
        shapeKind: SHAPE_KINDS.includes(overrides.shapeKind) ? overrides.shapeKind : "rounded",
        fill: overrides.fill ?? "#F3F4F6",
        stroke: overrides.stroke ?? "#111827",
        strokeWidthMm: Number.isFinite(Number(overrides.strokeWidthMm)) ? Number(overrides.strokeWidthMm) : 0.4,
        cornerRadiusMm: Number.isFinite(Number(overrides.cornerRadiusMm)) ? Number(overrides.cornerRadiusMm) : 2,
        dashArray: overrides.dashArray || "",
        sides: Math.max(3, Math.min(12, Number(overrides.sides) || 6)),
      };
    case "path":
      return {
        ...base,
        pathData: isSafePathData(overrides.pathData) ? overrides.pathData : "M 0 0 L 20 0 L 20 12 L 0 12 Z",
        fill: overrides.fill ?? "none",
        stroke: overrides.stroke ?? "#111827",
        strokeWidthMm: Number.isFinite(Number(overrides.strokeWidthMm)) ? Number(overrides.strokeWidthMm) : 0.4,
        isCutContour: Boolean(overrides.isCutContour),
      };
    case "image":
      return {
        ...base,
        assetId: overrides.assetId || null,
        src: overrides.src || "",
        cropFit: ["contain", "cover", "fill"].includes(overrides.cropFit) ? overrides.cropFit : "contain",
        aspectLocked: overrides.aspectLocked !== false,
        naturalWidth: Number(overrides.naturalWidth) || 0,
        naturalHeight: Number(overrides.naturalHeight) || 0,
      };
    case "logo":
      return {
        ...base,
        widthMm: roundMm(overrides.widthMm ?? 16),
        heightMm: roundMm(overrides.heightMm ?? 8),
        variant: overrides.variant || "default",
        fallbackText: overrides.fallbackText || "Babin Rentals",
        color: overrides.color || "#111827",
      };
    case "icon":
      return {
        ...base,
        widthMm: roundMm(overrides.widthMm ?? 7),
        heightMm: roundMm(overrides.heightMm ?? 7),
        iconName: overrides.iconName || "Camera",
        color: overrides.color || "#FFFFFF",
        badgeBg: overrides.badgeBg || "#0F172A",
        showBadge: overrides.showBadge !== false,
        bindCategory: Boolean(overrides.bindCategory),
      };
    case "qr":
      return {
        ...base,
        widthMm: roundMm(overrides.widthMm ?? 14),
        heightMm: roundMm(overrides.heightMm ?? 14),
        payload: overrides.payload ?? "https://babinrentals.com",
        ecc: ["L", "M", "Q", "H"].includes(overrides.ecc) ? overrides.ecc : "M",
        fgColor: overrides.fgColor || "#000000",
        bgColor: overrides.bgColor || "#FFFFFF",
        quietZoneModules: Math.max(1, Number(overrides.quietZoneModules) || 2),
        aspectLocked: overrides.aspectLocked !== false,
      };
    case "barcode":
      return {
        ...base,
        widthMm: roundMm(overrides.widthMm ?? 24),
        heightMm: roundMm(overrides.heightMm ?? 9),
        payload: overrides.payload ?? "CAM-FX3-01",
        format: overrides.format || "CODE128",
        showValue: overrides.showValue !== false,
        fgColor: overrides.fgColor || "#000000",
        bgColor: overrides.bgColor || "#FFFFFF",
      };
    case "group":
      return {
        ...base,
        childIds: Array.isArray(overrides.childIds) ? [...overrides.childIds] : [],
      };
    default:
      return base;
  }
}

export function createBlankDesign(opts = {}) {
  const now = new Date().toISOString();
  const widthMm = clampDim(opts.widthMm ?? DEFAULT_FREE_SIZE_MM.widthMm);
  const heightMm = clampDim(opts.heightMm ?? DEFAULT_FREE_SIZE_MM.heightMm);
  const shape = FREE_SHAPES.includes(opts.shape) ? opts.shape : "rounded";
  return {
    schemaVersion: DESIGN_SCHEMA_VERSION,
    id: opts.id || makeDesignId("proj"),
    name: String(opts.name || "Untitled Sticker").trim() || "Untitled Sticker",
    kind: ["free", "equipment-template", "location-template"].includes(opts.kind) ? opts.kind : "free",
    widthMm,
    heightMm,
    shape,
    cornerRadiusMm: Number.isFinite(Number(opts.cornerRadiusMm))
      ? Number(opts.cornerRadiusMm)
      : shape === "rounded"
        ? 2.5
        : 0,
    cutPath: shape === "path" && isSafePathData(opts.cutPath) ? opts.cutPath : undefined,
    bleedMm: Math.max(0, Math.min(10, Number(opts.bleedMm ?? 1.5) || 0)),
    safeMarginMm: Math.max(0, Math.min(15, Number(opts.safeMarginMm ?? 2) || 0)),
    background: opts.background || "#FFFFFF",
    layers: Array.isArray(opts.layers) ? opts.layers : [],
    folder: opts.folder || "General",
    tags: Array.isArray(opts.tags) ? [...opts.tags] : [],
    favourite: Boolean(opts.favourite),
    archived: Boolean(opts.archived),
    templateOriginId: opts.templateOriginId || null,
    createdAt: opts.createdAt || now,
    updatedAt: opts.updatedAt || now,
    revision: Number.isInteger(opts.revision) && opts.revision > 0 ? opts.revision : 1,
  };
}

function clampDim(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return DEFAULT_FREE_SIZE_MM.widthMm;
  return roundMm(Math.min(MAX_DIM_MM, Math.max(MIN_DIM_MM, n)));
}

/**
 * Validates a DesignDocument. Unknown future schema versions return { ok: true, readOnly: true }
 * so the editor opens safely without destroying data.
 */
export function validateDesignDocument(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object") {
    return { ok: false, readOnly: false, errors: ["Document must be a JSON object."] };
  }
  const version = Number(doc.schemaVersion);
  if (!Number.isInteger(version) || version < 1) {
    errors.push("Missing or invalid schemaVersion.");
  }
  const readOnly = Number.isInteger(version) && version > DESIGN_SCHEMA_VERSION;
  if (!doc.id || typeof doc.id !== "string") errors.push("Missing document id.");
  if (!Number.isFinite(Number(doc.widthMm)) || doc.widthMm < MIN_DIM_MM || doc.widthMm > MAX_DIM_MM) {
    errors.push(`widthMm must be between ${MIN_DIM_MM} and ${MAX_DIM_MM}.`);
  }
  if (!Number.isFinite(Number(doc.heightMm)) || doc.heightMm < MIN_DIM_MM || doc.heightMm > MAX_DIM_MM) {
    errors.push(`heightMm must be between ${MIN_DIM_MM} and ${MAX_DIM_MM}.`);
  }
  if (!FREE_SHAPES.includes(doc.shape)) {
    errors.push(`Unsupported shape: ${String(doc.shape)}.`);
  }
  if (doc.shape === "path" && doc.cutPath && !isSafePathData(doc.cutPath)) {
    errors.push("Custom cutPath is invalid or exceeds path complexity limits.");
  }
  if (!Array.isArray(doc.layers)) {
    errors.push("layers must be an array.");
  } else {
    if (doc.layers.length > MAX_LAYERS) {
      errors.push(`Layer count exceeds maximum limit (${MAX_LAYERS}).`);
    }
    const ids = new Set();
    const byId = new Map();
    for (const lyr of doc.layers) {
      if (!lyr || typeof lyr !== "object" || typeof lyr.id !== "string" || !lyr.id) {
        errors.push("Every layer must have a non-empty string id.");
        continue;
      }
      if (ids.has(lyr.id)) errors.push(`Duplicate layer id: ${lyr.id}`);
      ids.add(lyr.id);
      byId.set(lyr.id, lyr);
      if (!LAYER_TYPES.includes(lyr.type)) errors.push(`Unsupported layer type "${lyr.type}" on ${lyr.id}.`);
      if (
        !Number.isFinite(Number(lyr.xMm)) ||
        !Number.isFinite(Number(lyr.yMm)) ||
        !Number.isFinite(Number(lyr.widthMm)) ||
        !Number.isFinite(Number(lyr.heightMm)) ||
        lyr.widthMm <= 0 ||
        lyr.heightMm <= 0
      ) {
        errors.push(`Invalid geometry on layer ${lyr.id}.`);
      }
      if (lyr.type === "path" && !isSafePathData(lyr.pathData)) {
        errors.push(`Unsafe or over-complex pathData on layer ${lyr.id}.`);
      }
    }
    // Acyclic group check
    const visit = (id, stack) => {
      if (stack.has(id)) {
        errors.push(`Cyclic group reference detected involving ${id}.`);
        return;
      }
      const node = byId.get(id);
      if (!node || node.type !== "group" || !Array.isArray(node.childIds)) return;
      stack.add(id);
      for (const cid of node.childIds) visit(cid, stack);
      stack.delete(id);
    };
    for (const id of ids) visit(id, new Set());
  }
  return { ok: errors.length === 0, readOnly, errors };
}

/**
 * Explicitly resizes a design document according to a chosen resize policy:
 * - "scale": proportionally scales layer positions & sizes
 * - "preserve": keeps physical layer dimensions unchanged
 * - "manual": updates canvas dimensions only (user repositions manually)
 */
export function resizeDesignDocument(doc, { widthMm, heightMm, policy = "preserve" }) {
  const nextW = clampDim(widthMm);
  const nextH = clampDim(heightMm);
  const safePolicy = RESIZE_POLICIES.includes(policy) ? policy : "preserve";
  const sx = doc.widthMm > 0 ? nextW / doc.widthMm : 1;
  const sy = doc.heightMm > 0 ? nextH / doc.heightMm : 1;
  const sMin = Math.min(sx, sy);

  const layers =
    safePolicy === "scale"
      ? doc.layers.map((l) => {
          const next = {
            ...l,
            xMm: roundMm(l.xMm * sx),
            yMm: roundMm(l.yMm * sy),
            widthMm: roundMm(Math.max(1, l.widthMm * (l.type === "qr" && l.aspectLocked !== false ? sMin : sx))),
            heightMm: roundMm(Math.max(1, l.heightMm * (l.type === "qr" && l.aspectLocked !== false ? sMin : sy))),
          };
          if (l.fontSizePt) next.fontSizePt = Math.max(4, Math.round(l.fontSizePt * sMin * 10) / 10);
          return next;
        })
      : doc.layers;

  return {
    ...doc,
    widthMm: nextW,
    heightMm: nextH,
    layers,
    updatedAt: new Date().toISOString(),
    revision: (doc.revision || 1) + 1,
  };
}

/** Preflight audit for Free Design documents (warnings allow informed override). */
export function inspectFreeDesignPreflight(doc) {
  const warnings = [];
  if (!doc || !Array.isArray(doc.layers)) return warnings;
  const safe = doc.safeMarginMm || 0;
  const visibleLayers = doc.layers.filter((l) => l.visible !== false);

  visibleLayers.forEach((l, idx) => {
    if (l.type === "group") return;
    if (l.xMm < 0 || l.yMm < 0 || l.xMm + l.widthMm > doc.widthMm + 0.05 || l.yMm + l.heightMm > doc.heightMm + 0.05) {
      warnings.push({
        code: "OUT_OF_BOUNDS",
        layerId: l.id,
        severity: "warn",
        message: `"${l.name}" extends past the ${doc.widthMm}×${doc.heightMm} mm trim boundary.`,
      });
    } else if (
      safe > 0 &&
      !l.isCutContour &&
      (l.xMm < safe - 0.05 ||
        l.yMm < safe - 0.05 ||
        l.xMm + l.widthMm > doc.widthMm - safe + 0.05 ||
        l.yMm + l.heightMm > doc.heightMm - safe + 0.05)
    ) {
      warnings.push({
        code: "SAFE_MARGIN",
        layerId: l.id,
        severity: "info",
        message: `"${l.name}" sits inside the ${safe} mm safe margin.`,
      });
    }

    if (l.type === "qr" && !qrModulesFor(l.payload, l.ecc || "M")) {
      const hasText = Boolean(String(l.payload ?? "").trim());
      warnings.push({
        code: hasText ? "QR_TOO_LONG" : "EMPTY_QR",
        layerId: l.id,
        severity: "error",
        message: hasText
          ? `QR "${l.name}" holds more text than a QR code can carry. Shorten it.`
          : `QR "${l.name}" has no content, so it would print blank. Add its link or text.`,
      });
    }

    if (l.type === "barcode") {
      const geo = freeBarcodeGeometry(l);
      if (!geo) {
        warnings.push({
          code: "EMPTY_BARCODE",
          layerId: l.id,
          severity: "error",
          message: `Barcode "${l.name}" has no value it can encode, so it would print blank. Add its SKU or code.`,
        });
      } else {
        if (geo.value !== String(l.payload ?? "").trim()) {
          warnings.push({
            code: "BARCODE_CHARS_DROPPED",
            layerId: l.id,
            severity: "warn",
            message: `Barcode "${l.name}" can only carry plain letters, digits and symbols. It will encode "${geo.value}".`,
          });
        }
        if (geo.moduleMm < FREE_MIN_BAR_MM) {
          warnings.push({
            code: "BARCODE_THIN",
            layerId: l.id,
            severity: "warn",
            message: `Barcode "${l.name}" has bars ${geo.moduleMm.toFixed(2)} mm wide, under the ${FREE_MIN_BAR_MM} mm a scanner reads reliably. Make it at least ${freeBarcodeMinWidthMm(l)} mm wide or shorten the value.`,
          });
        }
      }
    }

    if (l.type === "qr") {
      if (Math.min(l.widthMm, l.heightMm) < 10) {
        warnings.push({
          code: "SMALL_QR",
          layerId: l.id,
          severity: "warn",
          message: `QR "${l.name}" is under 10 mm (${l.widthMm}×${l.heightMm} mm) and may be hard to scan.`,
        });
      }
      if (Math.abs(l.widthMm - l.heightMm) > 0.3) {
        warnings.push({
          code: "QR_ASPECT",
          layerId: l.id,
          severity: "warn",
          message: `QR "${l.name}" is not square (${l.widthMm}×${l.heightMm} mm).`,
        });
      }
      // Check if any higher layer overlaps the QR
      for (let j = idx + 1; j < visibleLayers.length; j += 1) {
        const upper = visibleLayers[j];
        if (upper.type === "group" || upper.isCutContour) continue;
        const hits =
          upper.xMm < l.xMm + l.widthMm &&
          upper.xMm + upper.widthMm > l.xMm &&
          upper.yMm < l.yMm + l.heightMm &&
          upper.yMm + upper.heightMm > l.yMm;
        if (hits) {
          warnings.push({
            code: "QR_OCCLUDED",
            layerId: l.id,
            severity: "warn",
            message: `QR "${l.name}" is overlapped by "${upper.name}".`,
          });
          break;
        }
      }
    }

    if (l.type === "logo" && (l.widthMm < 14 || l.heightMm < 5)) {
      warnings.push({
        code: "LOGO_FALLBACK",
        layerId: l.id,
        severity: "info",
        message: `Logo "${l.name}" is compact (${l.widthMm}×${l.heightMm} mm); rendering "${l.fallbackText || "Babin Rentals"}" text fallback.`,
      });
    }

    if (l.type === "image" && l.naturalWidth > 0 && l.naturalHeight > 0) {
      const dpiX = (l.naturalWidth / l.widthMm) * 25.4;
      const dpiY = (l.naturalHeight / l.heightMm) * 25.4;
      if (Math.min(dpiX, dpiY) < 150) {
        warnings.push({
          code: "LOW_RES_IMAGE",
          layerId: l.id,
          severity: "warn",
          message: `Image "${l.name}" is below 150 DPI (${Math.round(Math.min(dpiX, dpiY))} DPI) at print size.`,
        });
      }
    }
  });

  // The cutter cuts rounded rectangles (see freeDesignCutRadiusMm). Say so when the drawn outline is something else,
  // so nobody expects the cut file to follow an oval, a drawn outline or extra cut lines.
  const shapeNote =
    doc.shape === "ellipse" && Math.abs((doc.widthMm || 0) - (doc.heightMm || 0)) > 0.05
      ? "an oval"
      : doc.shape === "path"
        ? "a drawn outline"
        : null;
  if (shapeNote) {
    warnings.push({
      code: "CUT_SHAPE_APPROX",
      severity: "warn",
      message: `The sticker is ${shapeNote}, but cut files cut a rounded rectangle round it.`,
    });
  }
  if (doc.layers.some((l) => l.isCutContour && l.visible !== false)) {
    warnings.push({
      code: "CUT_LAYERS_NOT_CUT",
      severity: "warn",
      message: "Extra cut lines show in the preview only. Cut files cut the sticker's outline.",
    });
  }
  return warnings;
}
