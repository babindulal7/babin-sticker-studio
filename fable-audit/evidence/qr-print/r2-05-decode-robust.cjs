// Re-decodes every code in saved print documents at several raster scales with two independent decoders.
const L = require("./lib.cjs"); const fs = require("fs");
const { PNG } = require(L.NM + "pngjs"); const jsQR = require(L.NM + "jsqr"); const ZX = require(L.NM + "@zxing/library");
function lumArr(png, rot) {
  const w = png.width, h = png.height; const W = rot ? h : w, H = rot ? w : h; const out = new Uint8ClampedArray(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (w * y + x) * 4; const v = 0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2];
    if (rot) out[x * W + (h - 1 - y)] = v; else out[y * W + x] = v; }
  return { lum: out, W, H };
}
function zx(png, formats, rot) {
  const { lum, W, H } = lumArr(png, rot); const r = new ZX.MultiFormatReader(); const hints = new Map();
  hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS, formats.map((f) => ZX.BarcodeFormat[f])); hints.set(ZX.DecodeHintType.TRY_HARDER, true); r.setHints(hints);
  try { const res = r.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.RGBLuminanceSource(lum, W, H)))); return { text: res.getText(), format: ZX.BarcodeFormat[res.getBarcodeFormat()] }; } catch { return null; }
}
(async () => {
  const browser = await L.launch(); const out = [];
  const files = process.argv.slice(2);
  for (const file of files) for (const scale of [3, 4, 6, 8, 11.8]) { // 11.8 css-px scale = 1134 px/in... (3 -> 288 dpi, 4 -> 384, 6 -> 576)
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: scale });
    await ctx.addInitScript(() => { window.print = () => {}; window.close = () => {}; });
    const page = await ctx.newPage(); await page.setContent(fs.readFileSync(`${L.OUT}/${file}`, "utf8"), { waitUntil: "load" }); await page.emulateMedia({ media: "print" });
    await page.evaluate(() => document.fonts.ready);
    const targets = await page.evaluate(() => [...document.querySelectorAll('svg[aria-label="Scan QR"], svg[aria-label^="Barcode"]')].map((svg, i) => {
      svg.setAttribute("data-audit-i", i); const host = svg.closest("[data-sku]"); const kind = svg.getAttribute("aria-label") === "Scan QR" ? "qr" : "barcode";
      // the code plus its white box (parent) and 1.5 mm of whatever surrounds it
      const r = (kind === "qr" ? svg.parentElement : svg.parentElement).getBoundingClientRect(); const pad = 5.7;
      return { i, kind, sku: host?.getAttribute("data-sku"), tid: host?.getAttribute("data-template-id"), theme: host?.getAttribute("data-theme"), empty: !svg.querySelector("rect,path"),
        clip: { x: Math.max(0, r.left - pad + scrollX), y: Math.max(0, r.top - pad + scrollY), width: r.width + 2 * pad, height: r.height + 2 * pad } };
    }));
    for (const t of targets) {
      if (t.empty || t.clip.width < 2) { out.push({ file, scale, ...t, decoded: null, note: "empty svg" }); continue; }
      const buf = await page.screenshot({ clip: t.clip, fullPage: true, type: "png" }); const png = PNG.sync.read(buf);
      let res = null, by = null;
      if (t.kind === "qr") {
        const j = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), png.width, png.height);
        const z = zx(png, ["QR_CODE"], false);
        out.push({ file, scale, ...t, jsqr: j ? j.data : null, zxing: z ? z.text : null });
      } else {
        const z = zx(png, ["CODE_128", "CODE_39", "CODE_93", "EAN_13", "ITF", "CODABAR"], png.height > png.width) || zx(png, ["CODE_128", "CODE_39", "CODE_93", "EAN_13", "ITF", "CODABAR"], png.height <= png.width);
        out.push({ file, scale, ...t, zxing: z ? z.text : null, format: z?.format || null });
      }
    }
    await ctx.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-decode-robust.json`, JSON.stringify(out.map(({ clip, ...r }) => r), null, 1));
  // summary per code
  const by = new Map();
  for (const r of out) { const k = [r.file, r.kind, r.theme, r.tid, r.sku].join("|"); const e = by.get(k) || { k, kind: r.kind, sku: r.sku, n: 0, js: 0, zx: 0, vals: new Set(), note: r.note }; e.n++; if (r.jsqr != null) { e.js++; e.vals.add(r.jsqr); } if (r.zxing != null) { e.zx++; e.vals.add(r.zxing); } if (r.format) e.format = r.format; by.set(k, e); }
  for (const e of by.values()) { const vals = [...e.vals]; const flag = e.note ? "EMPTY" : vals.length === 0 ? "NEVER-DECODED" : vals.some((v) => v !== e.sku && !(e.kind === "qr" && v.includes("sku="))) ? "DIFFERENT" : (e.kind === "qr" ? e.js < e.n : e.zx < e.n) ? "partial" : "ok";
    if (flag !== "ok" || process.env.ALL) console.log(flag, e.k, e.kind === "qr" ? `jsQR ${e.js}/${e.n} zxing ${e.zx}/${e.n}` : `zxing ${e.zx}/${e.n} ${e.format || ""}`, JSON.stringify(vals)); }
  console.log("codes", by.size);
  await browser.close();
})();
