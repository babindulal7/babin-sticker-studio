import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { StickerRender, STICKER_THEMES } from "WT/src/components/sticker/StickerRender.jsx";
import { TEMPLATES, TEMPLATE_IDS, DEFAULT_SETTINGS, getEquipmentType, suggestTemplate, NAME_MIN_MM, resolveCodeType } from "WT/src/config/tokens.ts";
import { STICKER_FONT_FACE_CSS } from "WT/src/config/stickerFont.js";
import { FONT_FACE_CSS } from "WT/src/config/fonts.js";
import * as customTemplate from "WT/src/utils/customTemplate.js";
import * as customDimensions from "WT/src/utils/customDimensions.js";
import { smartStickerLayout } from "WT/src/utils/smartStickerLayout.js";
import { smartProofArtwork, smartProofInset } from "WT/src/utils/smartStickerPrintProof.js";
import { LayoutArtwork } from "WT/src/components/production/LayoutArtwork.jsx";
import { DEFAULT_LAYOUT_DRAFT } from "WT/src/utils/layoutDraft.js";
import * as layoutArtwork from "WT/src/utils/layoutArtwork.js";
import { markShortenedText, cutShortReport } from "WT/src/utils/textFit.js";
import { MANUAL_STICKER_GROUPS } from "WT/src/utils/manualStickerPresets.js";
import { manualLabelItem } from "WT/src/utils/manualLabels.js";
import { labelCodeType } from "WT/src/utils/codeGeometry.js";

const style = document.createElement("style");
style.textContent = FONT_FACE_CSS + STICKER_FONT_FACE_CSS + `
body{margin:0;background:#d9d9d9;font-family:'BR Inter',Arial,sans-serif}
#root{display:flex;flex-wrap:wrap;gap:14px;padding:14px;align-items:flex-start}
.cell{background:#eee;padding:6px;border:1px solid #bbb}
.cap{font:600 10px/1.25 'BR Inter',Arial;color:#111;max-width:420px;margin-bottom:4px;white-space:pre-wrap}
.cap.bad{color:#b00020}
h1{flex-basis:100%;font:700 15px 'BR Inter',Arial;margin:0}
`;
document.head.appendChild(style);
const root = createRoot(document.getElementById("root"));

function Cell({ c }) {
  let body;
  if (c.kind === "artwork") body = <LayoutArtwork elements={DEFAULT_LAYOUT_DRAFT} templateId={c.templateId} item={c.item} scale={c.scale} settings={c.settings} theme={c.theme||"light"} artworkOnly />;
  else body = <StickerRender templateId={c.templateId} item={c.item} scale={c.scale} theme={c.theme || "light"} codeType={c.codeType || "qr"} logoPlacement={c.logoPlacement || "auto"} fontScale={c.fontScale || "auto"} settings={c.settings} qrConfig={c.qrConfig || null} editableArtwork={c.editableArtwork || null} showDielines={!!c.dielines} />;
  return <div className="cell" data-cell={c.id}><div className="cap">{c.caption}</div><div className="stk" style={{display:"inline-block"}}>{body}</div></div>;
}
window.H = {
  TEMPLATES, TEMPLATE_IDS, DEFAULT_SETTINGS, STICKER_THEMES, NAME_MIN_MM, MANUAL_STICKER_GROUPS, DEFAULT_LAYOUT_DRAFT,
  getEquipmentType, suggestTemplate, customTemplate, customDimensions, smartStickerLayout, smartProofArtwork, smartProofInset, layoutArtwork, manualLabelItem, labelCodeType, resolveCodeType,
  render(cells, title) {
    flushSync(() => root.render(<>{title && <h1>{title}</h1>}{cells.map((c) => <Cell key={c.id} c={c} />)}</>));
  },
  async settle() { await document.fonts.load("800 16px 'BR Atkinson'"); await document.fonts.load("700 16px 'BR Atkinson'"); await document.fonts.ready; await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); },
  measure(scaleByCell) {
    const out = [];
    document.querySelectorAll("[data-cell]").forEach((cell) => {
      const id = cell.dataset.cell; const scale = scaleByCell[id];
      const stk = cell.querySelector(".stk").firstElementChild;
      if (!stk) { out.push({ id, empty: true }); return; }
      const fr = stk.getBoundingClientRect();
      const round = getComputedStyle(stk).borderRadius.includes("50%");
      const texts = [];
      const walker = document.createTreeWalker(stk, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (!n.nodeValue.trim()) continue;
        const el = n.parentElement; const cs = getComputedStyle(el);
        const range = document.createRange(); range.selectNodeContents(n);
        const rr = range.getBoundingClientRect();
        // nearest clipping ancestor
        let clip = el, clipRect = null;
        while (clip && stk.contains(clip)) { const o = getComputedStyle(clip); if (o.overflow !== "visible" || o.overflowX !== "visible") { clipRect = clip.getBoundingClientRect(); break; } clip = clip.parentElement; }
        clipRect = clipRect || fr;
        const fontPx = parseFloat(cs.fontSize);
        // glyph ink approx: tighten vertical by ascent/descent ignoring: use line box; horizontal is accurate
        const cutR = rr.right - Math.min(clipRect.right, fr.right), cutL = Math.max(clipRect.left, fr.left) - rr.left;
        const cutB = rr.bottom - Math.min(clipRect.bottom, fr.bottom), cutT = Math.max(clipRect.top, fr.top) - rr.top;
        const ell = (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 0.5);
        const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + Math.max(0.5, 0.25 * fontPx);
        let outsideCurve = 0;
        if (round) { const cx = fr.left + fr.width / 2, cy = fr.top + fr.height / 2, rx = fr.width / 2, ry = fr.height / 2;
          for (const [x, y] of [[rr.left, rr.top + fontPx*0.2], [rr.right, rr.top + fontPx*0.2], [rr.left, rr.bottom - fontPx*0.2], [rr.right, rr.bottom - fontPx*0.2]]) { const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d > outsideCurve) outsideCurve = d; } }
        texts.push({ text: n.nodeValue, layer: el.closest("[data-label-layer],[data-layout-layer]")?.getAttribute("data-label-layer") || el.closest("[data-layout-layer]")?.getAttribute("data-layout-layer") || "", mm: +(fontPx / scale).toFixed(2), weight: cs.fontWeight,
          cutRmm: +(cutR / scale).toFixed(2), cutLmm: +(cutL / scale).toFixed(2), cutBmm: +(cutB / scale).toFixed(2), cutTmm: +(cutT / scale).toFixed(2), ell, clamp, outsideCurve: +outsideCurve.toFixed(3),
          box: [rr.left - fr.left, rr.top - fr.top, rr.width, rr.height].map(v => +(v / scale).toFixed(2)) });
      }
      const badge = [...stk.querySelectorAll('svg[viewBox="0 0 24 24"]')].length;
      const imgs = [...stk.querySelectorAll("img")].map(i => { const r = i.getBoundingClientRect(); return { w: +(r.width / scale).toFixed(2), h: +(r.height / scale).toFixed(2), x: +((r.left - fr.left) / scale).toFixed(2), y: +((r.top - fr.top) / scale).toFixed(2), ok: i.complete && i.naturalWidth > 0, custom: !i.src.startsWith("data:image/png") ? i.src.slice(0, 30) : "" }; });
      const qrs = [...stk.querySelectorAll("svg")].filter(s => s.getAttribute("viewBox") !== "0 0 24 24").map(s => { const r = s.getBoundingClientRect(); return { x: +((r.left - fr.left) / scale).toFixed(2), y: +((r.top - fr.top) / scale).toFixed(2), w: +(r.width / scale).toFixed(2), h: +(r.height / scale).toFixed(2) }; });
      const short = markShortenedText(stk);
      out.push({ id, w: +(fr.width / scale).toFixed(2), h: +(fr.height / scale).toFixed(2), texts, badge, imgs, qrs, short, bg: getComputedStyle(stk).backgroundColor, allText: stk.textContent });
    });
    return out;
  },
};
