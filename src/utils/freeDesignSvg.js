// ST-22 / ST-26 / ST-28: Canonical SVG renderer and physical-DPI PNG exporter for Free Design documents.
// Single canonical renderer shared by editor preview, Print Queue, and vector SVG/PNG exports.

import QRCode from "qrcode";
import { DEFAULT_LOGO_WHITE } from "../config/defaultLogo.js";
import { isSafePathData, mmToDpiPx } from "./freeDesignDoc.js";

const qrMatrixCache = new Map();

export function getCachedQrModules(payload, ecc = "M") {
  const text = String(payload || "https://babinrentals.com");
  const key = `${ecc}::${text}`;
  if (qrMatrixCache.has(key)) return qrMatrixCache.get(key);
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: ecc });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const entry = { size, data };
    if (qrMatrixCache.size > 200) {
      const firstKey = qrMatrixCache.keys().next().value;
      qrMatrixCache.delete(firstKey);
    }
    qrMatrixCache.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

function escXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildPolygonPoints(w, h, sides = 6) {
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const pts = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
    pts.push(`${(cx + rx * Math.cos(a)).toFixed(2)},${(cy + ry * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}

function renderClipShape(doc) {
  const w = doc.widthMm;
  const h = doc.heightMm;
  if (doc.shape === "ellipse") {
    return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" />`;
  }
  if (doc.shape === "path" && doc.cutPath && isSafePathData(doc.cutPath)) {
    return `<path d="${escXml(doc.cutPath)}" />`;
  }
  const r = doc.shape === "rounded" ? Math.min(doc.cornerRadiusMm || 2.5, w / 2, h / 2) : 0;
  return `<rect x="0" y="0" width="${w}" height="${h}" rx="${r}" ry="${r}" />`;
}

function renderQrSvgGroup(l) {
  const mod = getCachedQrModules(l.payload || "https://babinrentals.com", l.ecc || "M");
  const qz = Math.max(1, Number(l.quietZoneModules) || 2);
  const bg = `<rect x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" fill="${escXml(l.bgColor || "#FFFFFF")}" />`;
  if (!mod) return bg;
  const total = mod.size + qz * 2;
  const cell = Math.min(l.widthMm, l.heightMm) / total;
  const ox = (l.widthMm - cell * total) / 2;
  const oy = (l.heightMm - cell * total) / 2;
  const rects = [];
  for (let y = 0; y < mod.size; y += 1) {
    for (let x = 0; x < mod.size; x += 1) {
      if (mod.data[y * mod.size + x]) {
        rects.push(
          `M${(ox + (x + qz) * cell).toFixed(3)},${(oy + (y + qz) * cell).toFixed(3)}h${cell.toFixed(3)}v${cell.toFixed(3)}h-${cell.toFixed(3)}z`
        );
      }
    }
  }
  return `${bg}<path d="${rects.join("")}" fill="${escXml(l.fgColor || "#000000")}" shape-rendering="crispEdges" />`;
}

function renderBarcodeSvgGroup(l) {
  const value = String(l.payload || "CAM-FX3-01");
  const bg = `<rect x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" fill="${escXml(l.bgColor || "#FFFFFF")}" />`;
  const padX = Math.max(1.2, l.widthMm * 0.06);
  const barH = l.showValue !== false ? l.heightMm * 0.68 : l.heightMm * 0.84;
  const usableW = Math.max(2, l.widthMm - padX * 2);
  // Deterministic visual bar pattern for canonical vector export (preserves leading zeros in text)
  const bits = [];
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    for (let b = 0; b < 7; b += 1) bits.push((code >> b) & 1);
    bits.push(0);
  }
  const step = usableW / Math.max(1, bits.length);
  const paths = [];
  bits.forEach((bit, idx) => {
    if (bit) {
      paths.push(
        `M${(padX + idx * step).toFixed(3)},${(l.heightMm * 0.08).toFixed(3)}h${(step * 0.85).toFixed(3)}v${barH.toFixed(3)}h-${(step * 0.85).toFixed(3)}z`
      );
    }
  });
  const textEl =
    l.showValue !== false
      ? `<text x="${(l.widthMm / 2).toFixed(2)}" y="${(l.heightMm * 0.94).toFixed(2)}" text-anchor="middle" font-family="monospace" font-size="${Math.max(1.8, l.heightMm * 0.22).toFixed(2)}" fill="${escXml(l.fgColor || "#000000")}">${escXml(value)}</text>`
      : "";
  return `${bg}<path d="${paths.join("")}" fill="${escXml(l.fgColor || "#000000")}" shape-rendering="crispEdges" />${textEl}`;
}

function renderLayerNode(l, { logoUri }) {
  if (!l || l.visible === false || l.type === "group") return "";
  const cx = l.xMm + l.widthMm / 2;
  const cy = l.yMm + l.heightMm / 2;
  const transform = l.rotationDeg
    ? `translate(${l.xMm} ${l.yMm}) rotate(${l.rotationDeg} ${l.widthMm / 2} ${l.heightMm / 2})`
    : `translate(${l.xMm} ${l.yMm})`;
  const opacityAttr = l.opacity < 1 ? ` opacity="${l.opacity}"` : "";

  let inner = "";
  switch (l.type) {
    case "text":
    case "variable": {
      const fontSizeMm = ((Number(l.fontSizePt) || 9) * 25.4) / 72;
      const anchor = l.align === "center" ? "middle" : l.align === "right" ? "end" : "start";
      const tx = l.align === "center" ? l.widthMm / 2 : l.align === "right" ? l.widthMm : 0;
      const lines = String(l.text || "").split(/\r?\n/);
      const lh = fontSizeMm * (Number(l.lineHeight) || 1.2);
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${tx.toFixed(2)}" dy="${idx === 0 ? fontSizeMm.toFixed(2) : lh.toFixed(2)}">${escXml(line)}</tspan>`
        )
        .join("");
      inner = `<text x="${tx.toFixed(2)}" y="0" text-anchor="${anchor}" fill="${escXml(l.color || "#111827")}" font-family="${escXml(l.fontFamily || "sans-serif")}" font-size="${fontSizeMm.toFixed(2)}" font-weight="${l.fontWeight || 700}"${l.italic ? ' font-style="italic"' : ""}${l.letterSpacing ? ` letter-spacing="${l.letterSpacing}"` : ""}>${tspans}</text>`;
      break;
    }
    case "shape": {
      const sw = Number(l.strokeWidthMm) || 0;
      const stroke = l.stroke && l.stroke !== "none" ? ` stroke="${escXml(l.stroke)}" stroke-width="${sw}"` : "";
      const dash = l.dashArray ? ` stroke-dasharray="${escXml(l.dashArray)}"` : "";
      const fill = ` fill="${escXml(l.fill || "none")}"`;
      if (l.shapeKind === "ellipse") {
        inner = `<ellipse cx="${l.widthMm / 2}" cy="${l.heightMm / 2}" rx="${l.widthMm / 2}" ry="${l.heightMm / 2}"${fill}${stroke}${dash} />`;
      } else if (l.shapeKind === "triangle") {
        inner = `<polygon points="${l.widthMm / 2},0 ${l.widthMm},${l.heightMm} 0,${l.heightMm}"${fill}${stroke}${dash} />`;
      } else if (l.shapeKind === "polygon") {
        inner = `<polygon points="${buildPolygonPoints(l.widthMm, l.heightMm, l.sides || 6)}"${fill}${stroke}${dash} />`;
      } else if (l.shapeKind === "line") {
        inner = `<line x1="0" y1="${l.heightMm / 2}" x2="${l.widthMm}" y2="${l.heightMm / 2}" stroke="${escXml(l.stroke || "#111827")}" stroke-width="${Math.max(0.3, sw)}"${dash} />`;
      } else if (l.shapeKind === "arrow") {
        const midY = l.heightMm / 2;
        const head = Math.min(l.widthMm * 0.3, l.heightMm * 0.6);
        inner = `<line x1="0" y1="${midY}" x2="${Math.max(0, l.widthMm - head * 0.6)}" y2="${midY}" stroke="${escXml(l.stroke || "#111827")}" stroke-width="${Math.max(0.4, sw)}" /><polygon points="${l.widthMm},${midY} ${l.widthMm - head},${midY - head / 2} ${l.widthMm - head},${midY + head / 2}" fill="${escXml(l.stroke || "#111827")}" />`;
      } else {
        const rx = l.shapeKind === "rounded" ? Math.min(l.cornerRadiusMm || 2, l.widthMm / 2, l.heightMm / 2) : 0;
        inner = `<rect x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" rx="${rx}" ry="${rx}"${fill}${stroke}${dash} />`;
      }
      break;
    }
    case "path": {
      if (isSafePathData(l.pathData)) {
        const sw = Number(l.strokeWidthMm) || 0.4;
        inner = `<path d="${escXml(l.pathData)}" fill="${escXml(l.fill || "none")}" stroke="${escXml(l.stroke || "#111827")}" stroke-width="${sw}" />`;
      }
      break;
    }
    case "logo": {
      // Automatic "Babin Rentals" text fallback on compact labels (< 14mm wide or < 5mm tall)
      if (l.widthMm < 14 || l.heightMm < 5 || !logoUri) {
        const fs = Math.min(l.heightMm * 0.65, l.widthMm * 0.16);
        inner = `<text x="${(l.widthMm / 2).toFixed(2)}" y="${(l.heightMm * 0.68).toFixed(2)}" text-anchor="middle" font-family="sans-serif" font-size="${fs.toFixed(2)}" font-weight="800" fill="${escXml(l.color || "#111827")}">${escXml(l.fallbackText || "Babin Rentals")}</text>`;
      } else {
        inner = `<image href="${escXml(logoUri)}" x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" preserveAspectRatio="xMidYMid meet" />`;
      }
      break;
    }
    case "image": {
      if (l.src && l.src.startsWith("data:image/")) {
        const par = l.cropFit === "cover" ? "xMidYMid slice" : l.cropFit === "fill" ? "none" : "xMidYMid meet";
        inner = `<image href="${escXml(l.src)}" x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" preserveAspectRatio="${par}" />`;
      }
      break;
    }
    case "icon": {
      const c = escXml(l.color || "#111827");
      inner = `<rect x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" rx="${(Math.min(l.widthMm, l.heightMm) * 0.22).toFixed(2)}" fill="${c}" /><circle cx="${(l.widthMm / 2).toFixed(2)}" cy="${(l.heightMm / 2).toFixed(2)}" r="${(Math.min(l.widthMm, l.heightMm) * 0.24).toFixed(2)}" fill="#FFFFFF" />`;
      break;
    }
    case "qr":
      inner = renderQrSvgGroup(l);
      break;
    case "barcode":
      inner = renderBarcodeSvgGroup(l);
      break;
    default:
      return "";
  }
  return `<g data-layer-id="${escXml(l.id)}" data-cx="${cx.toFixed(2)}" data-cy="${cy.toFixed(2)}" transform="${transform}"${opacityAttr}>${inner}</g>`;
}

/**
 * Renders a Free Design document into a standalone, physical-dimension SVG string.
 * Separates decorative artwork (<g id="artwork">) from cutter contours (<g id="cut-contour">).
 */
export function renderDesignToSvgString(
  doc,
  { logoUri = DEFAULT_LOGO_WHITE, includeCutContour = true, monochrome = false } = {}
) {
  const w = doc.widthMm;
  const h = doc.heightMm;
  const clipId = `clip-${escXml(doc.id || "fd")}`;
  const clipEl = renderClipShape(doc);

  const artworkLayers = (doc.layers || []).filter((l) => !l.isCutContour);
  const cutLayers = (doc.layers || []).filter((l) => l.isCutContour && l.visible !== false);

  const artworkSvg = artworkLayers.map((l) => renderLayerNode(l, { logoUri })).join("");
  const customCutsSvg = cutLayers
    .map((l) => renderLayerNode({ ...l, fill: "none", stroke: "#E11D48" }, { logoUri }))
    .join("");

  const cutContourGroup = includeCutContour
    ? `<g id="cut-contour" data-layer="cut" fill="none" stroke="#E11D48" stroke-width="0.2">${clipEl}${customCutsSvg}</g>`
    : "";

  const monoFilter = monochrome ? ' style="filter:grayscale(1) contrast(1.6)"' : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"${monoFilter}>`,
    `<defs><clipPath id="${clipId}">${clipEl}</clipPath></defs>`,
    `<g id="artwork" clip-path="url(#${clipId})">`,
    `<rect x="0" y="0" width="${w}" height="${h}" fill="${escXml(doc.background || "#FFFFFF")}" />`,
    artworkSvg,
    `</g>`,
    cutContourGroup,
    `</svg>`,
  ].join("");
}

/** Renders the canonical SVG into a physical-DPI PNG data URL (e.g. 40mm @ 300 DPI = 472×472 px). */
export async function exportDesignToPngDataUrl(
  doc,
  { dpi = 300, logoUri = DEFAULT_LOGO_WHITE, includeCutContour = false } = {}
) {
  const pxW = mmToDpiPx(doc.widthMm, dpi);
  const pxH = mmToDpiPx(doc.heightMm, dpi);
  const svgStr = renderDesignToSvgString(doc, { logoUri, includeCutContour });
  if (typeof document === "undefined") {
    return { widthPx: pxW, heightPx: pxH, svgString: svgStr, dataUrl: null };
  }
  const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, pxW, pxH);
    return { widthPx: pxW, heightPx: pxH, svgString: svgStr, dataUrl: canvas.toDataURL("image/png") };
  } finally {
    URL.revokeObjectURL(url);
  }
}
