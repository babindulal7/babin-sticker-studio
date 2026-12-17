// Decodes QR codes out of the Chromium-generated PDF itself (rendered by Chromium's PDF viewer at 600%), by scanning
// overlapping tiles, and compares the multiset of (payload, printed width) with the codes in the print HTML.
const L = require("./lib.cjs"); const fs = require("fs"); const { chromium } = require(L.NM + "playwright");
const { PNG } = require(L.NM + "pngjs"); const jsQR = require(L.NM + "jsqr");
const Z = 6; const PXMM = (96 / 25.4) * Z;
(async () => {
  const browser = await chromium.launch({ executablePath: "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe", headless: false, args: ["--headless=new"] });
  const plain = await L.launch(); const summary = [];
  for (const base of process.argv.slice(2)) {
    const ctx = await plain.newContext(); await ctx.addInitScript(() => { window.print = () => {}; window.close = () => {}; });
    const hp = await ctx.newPage(); await hp.setContent(fs.readFileSync(`${L.OUT}/${base}.html`, "utf8"), { waitUntil: "load" }); await hp.emulateMedia({ media: "print" });
    const expected = await hp.evaluate(() => [...document.querySelector(".page-sheet").querySelectorAll('svg[aria-label="Scan QR"]')].map((svg) => { const h = svg.closest("[data-sku]"); const r = svg.getBoundingClientRect(); const vb = svg.viewBox.baseVal.width; const sheet = h.closest(".page-sheet").getBoundingClientRect();
      const xs = [...svg.querySelector("path").getAttribute("d").matchAll(/M(\d+),(\d+)/g)].map((m) => +m[1]); const mods = Math.max(...xs) - Math.min(...xs) + 1;
      return { sku: h.dataset.sku, tid: h.dataset.templateId, theme: h.dataset.theme, margin: Math.min(...xs), mods, moduleMm: r.width / vb / (96 / 25.4), xMm: (r.left - sheet.left) / (96 / 25.4), yMm: (r.top - sheet.top) / (96 / 25.4), fracX: +((r.left - sheet.left) % 1).toFixed(3), fracY: +((r.top - sheet.top) % 1).toFixed(3), fracB: +((r.bottom - sheet.top) % 1).toFixed(3) }; }));
    await ctx.close();
    const page = await browser.newPage({ viewport: { width: Math.ceil(216 * PXMM), height: Math.ceil(300 * PXMM) } });
    await page.goto("file:///" + `${L.OUT}/${base}.pdf`.replace(/\\/g, "/") + `#zoom=${Z * 100}&toolbar=0&navpanes=0&scrollbar=0`); await page.waitForTimeout(5000);
    const buf = await page.screenshot(); await page.close(); const p = PNG.sync.read(buf);
    const T = Math.round(26 * PXMM), S = Math.round(7 * PXMM); const found = [];
    for (let y = 0; y < p.height - 100; y += S) for (let x = 0; x < p.width - 100; x += S) {
      const w = Math.min(T, p.width - x), h = Math.min(T, p.height - y); const t = new Uint8ClampedArray(w * h * 4);
      for (let r = 0; r < h; r++) { const s = ((y + r) * p.width + x) * 4; t.set(p.data.subarray(s, s + w * 4), r * w * 4); }
      const j = jsQR(t, w, h); if (!j) continue; const fx = x + j.location.topLeftCorner.x, fy = y + j.location.topLeftCorner.y;
      if (!found.some((f) => f.data === j.data && Math.abs(f.x - fx) < 40 && Math.abs(f.y - fy) < 40)) found.push({ data: j.data, x: fx, y: fy });
    }
    const matches = (e, f) => f.data === e.sku || decodeURIComponent((f.data.split("sku=")[1] || "")) === e.sku;
    const pool = found.slice(); const failed = []; let ok = 0;
    for (const e of expected) { const i = pool.findIndex((f) => matches(e, f)); if (i >= 0) { pool.splice(i, 1); ok++; } else failed.push(e); }
    console.log(base, "QR on page 1 of html:", expected.length, "| decoded from the PDF render (tile scan):", found.length, "| expected codes with a decoded match:", ok, "| unexpected payloads:", JSON.stringify(pool.map((f) => f.data)));
    for (const f of failed) console.log("   NOT DECODED FROM PDF", JSON.stringify({ sku: f.sku, tid: f.tid, theme: f.theme, margin: f.margin, moduleMm: +f.moduleMm.toFixed(4), fracY: f.fracY, fracB: f.fracB }));
    fs.writeFileSync(`${L.OUT}/pdfview-${base}.png`, buf);
    summary.push({ base, found: found.length, ok, expected });
  }
  fs.writeFileSync(`${L.OUT}/r2-pdf-decode.json`, JSON.stringify(summary, null, 1));
  await browser.close(); await plain.close();
})();
