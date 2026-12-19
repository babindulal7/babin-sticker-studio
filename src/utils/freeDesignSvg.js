// ST-22 / ST-26 / ST-28: Canonical SVG renderer and physical-DPI PNG exporter for Free Design documents.
// Single canonical renderer shared by editor preview, Print Queue, and vector SVG/PNG exports.

import { DEFAULT_LOGO_DARK, DEFAULT_LOGO_WHITE } from "../config/defaultLogo.js";
import { isSafePathData, mmToDpiPx } from "./freeDesignDoc.js";
import { freeBarcodeGeometry, qrModulesFor } from "./freeDesignCodes.js";

/** Kept for callers of the old name: the QR modules for a payload, or null when it is empty or too long. */
export function getCachedQrModules(payload, ecc = "M") {
  return qrModulesFor(payload, ecc);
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
  // An empty or too-long payload draws no code (never a stand-in address); preflight reports it as an error.
  const mod = qrModulesFor(l.payload, l.ecc || "M");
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
  const bg = `<rect x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" fill="${escXml(l.bgColor || "#FFFFFF")}" />`;
  // A real Code 128 symbol with its 10-module quiet zone at each end inside the layer box. An empty value draws
  // no bars (never a stand-in SKU); preflight reports it as an error.
  const geo = freeBarcodeGeometry(l);
  if (!geo) return bg;
  const fg = escXml(l.fgColor || "#000000");
  const top = l.heightMm * 0.08;
  const barH = l.showValue !== false ? l.heightMm * 0.68 : l.heightMm * 0.84;
  const paths = [];
  let i = 0;
  while (i < geo.pattern.length) {
    if (geo.pattern[i] !== "1") {
      i += 1;
      continue;
    }
    let run = 1;
    while (geo.pattern[i + run] === "1") run += 1;
    const x = geo.quietMm + i * geo.moduleMm;
    paths.push(
      `M${x.toFixed(4)},${top.toFixed(3)}h${(run * geo.moduleMm).toFixed(4)}v${barH.toFixed(3)}h-${(run * geo.moduleMm).toFixed(4)}z`
    );
    i += run;
  }
  const textEl =
    l.showValue !== false
      ? `<text x="${(l.widthMm / 2).toFixed(2)}" y="${(l.heightMm * 0.94).toFixed(2)}" text-anchor="middle" font-family="monospace" font-size="${Math.max(1.8, l.heightMm * 0.22).toFixed(2)}" fill="${fg}">${escXml(geo.value)}</text>`
      : "";
  return `${bg}<path data-code128="${escXml(geo.value)}" d="${paths.join("")}" fill="${fg}" shape-rendering="crispEdges" />${textEl}`;
}

// Official Babin Rentals monochrome gear category icons (24x24 grid, matching TypeBadge.jsx).
const CATEGORY_ICON_SVG = {
  Camera:
    '<path fill-rule="evenodd" d="M4.5 7H19.5A2.5 2.5 0 0 1 22 9.5V17.5A2.5 2.5 0 0 1 19.5 20H4.5A2.5 2.5 0 0 1 2 17.5V9.5A2.5 2.5 0 0 1 4.5 7Z M7.8 13.5A4.2 4.2 0 1 0 16.2 13.5A4.2 4.2 0 1 0 7.8 13.5Z M10.2 13.5A1.8 1.8 0 1 0 13.8 13.5A1.8 1.8 0 1 0 10.2 13.5Z"/><path d="M8 7V5.5A1 1 0 0 1 9 4.5H15A1 1 0 0 1 16 5.5V7Z"/>',
  Lens: '<path fill-rule="evenodd" d="M2.5 12A9.5 9.5 0 1 0 21.5 12A9.5 9.5 0 1 0 2.5 12Z M5 12A7 7 0 1 0 19 12A7 7 0 1 0 5 12Z M8.4 12A3.6 3.6 0 1 0 15.6 12A3.6 3.6 0 1 0 8.4 12Z"/>',
  Lighting:
    '<path d="M12 2.5A7 7 0 0 0 8 15.2V17A1.5 1.5 0 0 0 9.5 18.5H14.5A1.5 1.5 0 0 0 16 17V15.2A7 7 0 0 0 12 2.5Z"/><rect x="9.5" y="20" width="5" height="1.8" rx="0.9"/>',
  Grip: '<circle cx="12" cy="6.2" r="2.6"/><path d="M12 8.6L5.5 21M12 8.6L18.5 21M12 8.6V22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  Audio:
    '<rect x="8.75" y="2.5" width="6.5" height="11.5" rx="3.25"/><path d="M5.5 10.5A6.5 6.5 0 0 0 18.5 10.5M12 17V21M8.5 21H15.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  Wireless:
    '<circle cx="12" cy="16" r="2.2"/><path d="M8.46 12.46A5 5 0 0 1 15.54 12.46M5.64 9.64A9 9 0 0 1 18.36 9.64M2.81 6.81A13 13 0 0 1 21.19 6.81" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  "Battery / Power":
    '<path fill-rule="evenodd" d="M4.5 7H17.5A2 2 0 0 1 19.5 9V15A2 2 0 0 1 17.5 17H4.5A2 2 0 0 1 2.5 15V9A2 2 0 0 1 4.5 7Z M12.6 8.6L8.4 12.6H11.4L10.6 15.4L14.8 11.4H11.8Z"/><rect x="19.5" y="10" width="2.5" height="4" rx="0.8"/>',
  Monitor:
    '<path fill-rule="evenodd" d="M4 4H20A2 2 0 0 1 22 6V14A2 2 0 0 1 20 16H4A2 2 0 0 1 2 14V6A2 2 0 0 1 4 4Z M4.8 6.8H19.2V13.2H4.8Z"/><path d="M10.5 16H13.5V18.5H10.5Z"/><path d="M7 18.5H17V21H7Z"/>',
  Accessories:
    '<rect x="8.5" y="2.5" width="2" height="6.5" rx="0.6"/><rect x="13.5" y="2.5" width="2" height="6.5" rx="0.6"/><rect x="5" y="9" width="14" height="8" rx="2.5"/><path d="M12 17V19.5Q12 21.5 14 21.5H17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  Cable:
    '<path fill-rule="evenodd" d="M12 3.5A3 3 0 1 0 12 9.5A3 3 0 1 0 12 3.5Z M12 5.5A1.5 1.5 0 1 0 12 7.5A1.5 1.5 0 1 0 12 5.5Z"/><path d="M12 9.5V20M8 16H16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  Other:
    '<rect x="2" y="4" width="20" height="4.2" rx="1"/><path fill-rule="evenodd" d="M3.5 9.2H20.5V20.5A1 1 0 0 1 19.5 21.5H4.5A1 1 0 0 1 3.5 20.5Z M10 12.8H14V14.6H10Z"/>',
};

function resolveCategoryIconMarkup(name) {
  const raw = String(name || "Camera").trim();
  if (CATEGORY_ICON_SVG[raw]) return CATEGORY_ICON_SVG[raw];
  const low = raw.toLowerCase();
  if (low.includes("cam") || low.includes("gimbal")) return CATEGORY_ICON_SVG.Camera;
  if (low.includes("lens")) return CATEGORY_ICON_SVG.Lens;
  if (low.includes("light")) return CATEGORY_ICON_SVG.Lighting;
  if (low.includes("grip") || low.includes("tripod") || low.includes("case")) return CATEGORY_ICON_SVG.Grip;
  if (low.includes("audio") || low.includes("mic")) return CATEGORY_ICON_SVG.Audio;
  if (low.includes("wire")) return CATEGORY_ICON_SVG.Wireless;
  if (low.includes("batt") || low.includes("power")) return CATEGORY_ICON_SVG["Battery / Power"];
  if (low.includes("monit")) return CATEGORY_ICON_SVG.Monitor;
  if (low.includes("cable")) return CATEGORY_ICON_SVG.Cable;
  if (low.includes("acc") || low.includes("adapt")) return CATEGORY_ICON_SVG.Accessories;
  return CATEGORY_ICON_SVG.Other;
}

// The built-in logo is drawn in white ink. A "dark" logo layer swaps in the dark-ink build so the wordmark reads on
// paper. Only the built-in logo changes: a customer logo is drawn exactly as supplied.
function logoSourceFor(l, logoUri) {
  return l.variant === "dark" && logoUri === DEFAULT_LOGO_WHITE ? DEFAULT_LOGO_DARK : logoUri;
}

function renderLayerNode(l, { logoUri }) {
  if (!l || l.visible === false || l.type === "group") return "";
  const hw = l.widthMm / 2;
  const hh = l.heightMm / 2;
  const cx = l.xMm + hw;
  const cy = l.yMm + hh;
  const tfParts = [`translate(${l.xMm} ${l.yMm})`];
  if (l.rotationDeg) tfParts.push(`rotate(${l.rotationDeg} ${hw} ${hh})`);
  if (l.flipX || l.flipY) {
    tfParts.push(`translate(${hw} ${hh}) scale(${l.flipX ? -1 : 1} ${l.flipY ? -1 : 1}) translate(${-hw} ${-hh})`);
  }
  const transform = tfParts.join(" ");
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
      const src = logoSourceFor(l, logoUri);
      // Automatic "Babin Rentals" text fallback on compact labels (< 14mm wide or < 5mm tall)
      if (l.widthMm < 14 || l.heightMm < 5 || !src) {
        const fs = Math.min(l.heightMm * 0.65, l.widthMm * 0.16);
        inner = `<text x="${(l.widthMm / 2).toFixed(2)}" y="${(l.heightMm * 0.68).toFixed(2)}" text-anchor="middle" font-family="sans-serif" font-size="${fs.toFixed(2)}" font-weight="800" fill="${escXml(l.color || "#111827")}">${escXml(l.fallbackText || "Babin Rentals")}</text>`;
      } else {
        inner = `<image href="${escXml(src)}" x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" preserveAspectRatio="xMidYMid meet" />`;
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
      const glyphColor = escXml(l.color || "#FFFFFF");
      const bg = escXml(l.badgeBg || "#0F172A");
      const showBadge = l.showBadge !== false;
      const r = (Math.min(l.widthMm, l.heightMm) * 0.22).toFixed(2);
      const pad = showBadge ? Math.min(l.widthMm, l.heightMm) * 0.17 : 0;
      const gw = Math.max(0.5, l.widthMm - pad * 2);
      const gh = Math.max(0.5, l.heightMm - pad * 2);
      const markup = resolveCategoryIconMarkup(l.iconName).replaceAll("currentColor", glyphColor);
      const badgeEl = showBadge
        ? `<rect x="0" y="0" width="${l.widthMm}" height="${l.heightMm}" rx="${r}" fill="${bg}" />`
        : "";
      inner = `${badgeEl}<svg x="${pad.toFixed(2)}" y="${pad.toFixed(2)}" width="${gw.toFixed(2)}" height="${gh.toFixed(2)}" viewBox="0 0 24 24" fill="${glyphColor}" style="color:${glyphColor}">${markup}</svg>`;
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
  { logoUri = DEFAULT_LOGO_WHITE, includeCutContour = true, monochrome = false, inlineUniqueIds = false } = {}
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

  const artworkId = inlineUniqueIds ? `artwork-${escXml(doc.id || "doc")}` : "artwork";
  const cutId = inlineUniqueIds ? `cut-contour-${escXml(doc.id || "doc")}` : "cut-contour";
  const cutContourGroup = includeCutContour
    ? `<g id="${cutId}" data-layer="cut" fill="none" stroke="#E11D48" stroke-width="0.2">${clipEl}${customCutsSvg}</g>`
    : "";

  const monoFilter = monochrome ? ' style="filter:grayscale(1) contrast(1.6)"' : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"${monoFilter}>`,
    `<defs><clipPath id="${clipId}">${clipEl}</clipPath></defs>`,
    `<g id="${artworkId}" data-layer="artwork" clip-path="url(#${clipId})">`,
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

/**
 * Builds a single-page print-ready PDF 1.4 byte array whose MediaBox matches exact physical mm
 * (1 mm = 72 / 25.4 pt) with zero silent fit-to-page scaling, embedding a baseline JPEG image.
 */
export function buildPhysicalMmPdfBytes(jpegBytes, imgWidthPx, imgHeightPx, widthMm, heightMm) {
  const ptW = ((Number(widthMm) || 40) * 72) / 25.4;
  const ptH = ((Number(heightMm) || 40) * 72) / 25.4;
  const wStr = ptW.toFixed(3);
  const hStr = ptH.toFixed(3);
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [0];

  const pushStr = (str) => {
    const b = enc.encode(str);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (bytes) => {
    chunks.push(bytes);
    offset += bytes.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // 1: Catalog
  offsets.push(offset);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  offsets.push(offset);
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page with exact physical MediaBox & TrimBox in PDF points
  offsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wStr} ${hStr}] /TrimBox [0 0 ${wStr} ${hStr}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (DCTDecode JPEG)
  offsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // 5: Page content stream drawing Im0 at exact 1:1 physical mm size
  const contentStream = `q\n${wStr} 0 0 ${hStr} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  // Cross-reference table
  const xrefStart = offset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/** Exports the canonical Free Design into an offline print-ready physical-mm PDF Blob. */
export async function exportDesignToPdfBlob(
  doc,
  { dpi = 300, logoUri = DEFAULT_LOGO_WHITE, includeCutContour = false } = {}
) {
  const pxW = mmToDpiPx(doc.widthMm, dpi);
  const pxH = mmToDpiPx(doc.heightMm, dpi);
  const svgStr = renderDesignToSvgString(doc, { logoUri, includeCutContour });
  if (typeof document === "undefined") {
    return { widthPx: pxW, heightPx: pxH, widthMm: doc.widthMm, heightMm: doc.heightMm, blob: null };
  }
  const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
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
    ctx.fillStyle = doc.background || "#FFFFFF";
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.drawImage(img, 0, 0, pxW, pxH);
    const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.96);
    const base64 = jpegDataUrl.split(",")[1] || "";
    const bin = atob(base64);
    const jpegBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) jpegBytes[i] = bin.charCodeAt(i);
    const pdfBytes = buildPhysicalMmPdfBytes(jpegBytes, pxW, pxH, doc.widthMm, doc.heightMm);
    return {
      widthPx: pxW,
      heightPx: pxH,
      widthMm: doc.widthMm,
      heightMm: doc.heightMm,
      blob: new Blob([pdfBytes], { type: "application/pdf" }),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
