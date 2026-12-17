// Fills one A4 sheet with copies of one label, prints it through the app, makes the Chromium PDF, renders that PDF with
// Chromium's PDF viewer and counts how many of the QR codes decode. Reports which sheet rows lose codes.
const L = require("./lib.cjs");
const fs = require("fs");
const { chromium } = require(L.NM + "playwright");
const { PNG } = require(L.NM + "pngjs");
const jsQR = require(L.NM + "jsqr");
const Z = 6;
const PXMM = (96 / 25.4) * Z;
const GOOD = "https://babinrentals.com/products/sony-fx3-cinema-camera";
const JOBS = [
  { name: "t1-light", tid: "t1", theme: "light", qty: 150, sku: "CAM-FX3-01" },
  { name: "t1-dark", tid: "t1", theme: "dark", qty: 150, sku: "CAM-FX3-01" },
  { name: "t1-warning", tid: "t1", theme: "warning", qty: 150, sku: "CAM-FX3-01" },
  { name: "t2-light", tid: "t2", theme: "light", qty: 65, sku: "CAM-FX3-01" },
  { name: "t2x-url-light", tid: "t2x", theme: "light", qty: 30, sku: "URL-FX3-01", qr_url: GOOD },
  { name: "t2l-url-light", tid: "t2l", theme: "light", qty: 40, sku: "URL-FX3-01", qr_url: GOOD },
  { name: "tov-url-light", tid: "tov", theme: "light", qty: 30, sku: "URL-FX3-01", qr_url: GOOD },
  { name: "t3-light-control", tid: "t3", theme: "light", qty: 16, sku: "CAM-FX3-01" },
];
(async () => {
  const only = process.argv[2] ? process.argv[2].split(",") : null;
  const plain = await L.launch();
  const viewer = await chromium.launch({ executablePath: "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe", headless: false, args: ["--headless=new"] });
  const out = [];
  for (const job of JOBS.filter((j) => !only || only.includes(j.name))) {
    const queue = [{ item: { id: "f1", sku: job.sku, name: "Sony FX3 Body", category: "Camera", ...(job.qr_url ? { qr_url: job.qr_url } : {}) }, templateId: job.tid, qty: job.qty, copies: true, options: { theme: job.theme, codeType: "qr" } }];
    const { page, context } = await L.openApp(plain, { queue, settings: { codeOnSmallLabels: true } });
    const st = await L.status(page);
    const html = await L.capturePrint(page);
    await context.close();
    if (!html) {
      console.log(job.name, "NO DOC", st.reason);
      continue;
    }
    fs.writeFileSync(`${L.OUT}/r2-fill-${job.name}.html`, html);
    // PDF (first sheet only is examined) + expected codes of sheet 1 from the DOM
    const ctx = await plain.newContext();
    await ctx.addInitScript(() => {
      window.print = () => {};
      window.close = () => {};
    });
    const hp = await ctx.newPage();
    await hp.setContent(html, { waitUntil: "load" });
    await hp.emulateMedia({ media: "print" });
    const expected = await hp.evaluate(() => {
      const sheet = document.querySelector(".page-sheet");
      const sr = sheet.getBoundingClientRect();
      return [...sheet.querySelectorAll('svg[aria-label="Scan QR"]')].map((svg) => {
        const r = svg.getBoundingClientRect();
        const host = svg.closest("[data-sku]").getBoundingClientRect();
        const xs = [...svg.querySelector("path").getAttribute("d").matchAll(/M(\d+),(\d+)/g)].map((m) => +m[1]);
        return { labelYmm: (host.top - sr.top) / (96 / 25.4), labelXmm: (host.left - sr.left) / (96 / 25.4), svgTopPx: r.top - sr.top, svgBottomPx: r.bottom - sr.top, svgLeftPx: r.left - sr.left, svgRightPx: r.right - sr.left, svgPx: r.width, margin: Math.min(...xs), vb: svg.viewBox.baseVal.width };
      });
    });
    const pdfBytes = await hp.pdf({ preferCSSPageSize: true, printBackground: true, pageRanges: "1" });
    fs.writeFileSync(`${L.OUT}/r2-fill-${job.name}.pdf`, pdfBytes);
    await ctx.close();
    const vp = await viewer.newPage({ viewport: { width: Math.ceil(216 * PXMM), height: Math.ceil(300 * PXMM) } });
    await vp.goto("file:///" + `${L.OUT}/r2-fill-${job.name}.pdf`.replace(/\\/g, "/") + `#zoom=${Z * 100}&toolbar=0&navpanes=0&scrollbar=0`);
    await vp.waitForTimeout(5000);
    const buf = await vp.screenshot();
    await vp.close();
    fs.writeFileSync(`${L.OUT}/pdfview-fill-${job.name}.png`, buf);
    const p = PNG.sync.read(buf);
    const T = Math.round(24 * PXMM),
      S = Math.round(5 * PXMM);
    const found = [];
    for (let y = 0; y < p.height - 60; y += S)
      for (let x = 0; x < p.width - 60; x += S) {
        const w = Math.min(T, p.width - x),
          h = Math.min(T, p.height - y);
        const t = new Uint8ClampedArray(w * h * 4);
        for (let r = 0; r < h; r++) {
          const s = ((y + r) * p.width + x) * 4;
          t.set(p.data.subarray(s, s + w * 4), r * w * 4);
        }
        const j = jsQR(t, w, h);
        if (!j) continue;
        const fx = x + j.location.topLeftCorner.x,
          fy = y + j.location.topLeftCorner.y;
        if (!found.some((f) => Math.abs(f.x - fx) < 30 && Math.abs(f.y - fy) < 30)) found.push({ data: j.data, x: fx, y: fy });
      }
    // group expected and found by row
    const rowsExp = {};
    for (const e of expected) {
      const k = e.labelYmm.toFixed(1);
      (rowsExp[k] = rowsExp[k] || []).push(e);
    }
    const ys = [...new Set(found.map((f) => Math.round(f.y / 8)))].sort((a, b) => a - b);
    const rowsFound = [];
    for (const f of found.sort((a, b) => a.y - b.y)) {
      const r = rowsFound.find((r) => Math.abs(r.y - f.y) < 20);
      if (r) r.n++;
      else rowsFound.push({ y: f.y, n: 1 });
    }
    const expRows = Object.entries(rowsExp).map(([y, list]) => ({ yMm: +y, n: list.length, svgTopFrac: +(list[0].svgTopPx % 1).toFixed(3), svgBottomFrac: +(list[0].svgBottomPx % 1).toFixed(3), margin: list[0].margin, svgPx: +list[0].svgPx.toFixed(3) }));
    // map found rows onto expected rows by order of y (same spacing): origin from the first found row that is full
    const pitchPx = expRows.length > 1 ? (expRows[1].yMm - expRows[0].yMm) * PXMM : 0;
    const base = rowsFound.length ? rowsFound[0].y : 0;
    const firstIdxGuess = (r) => (pitchPx ? Math.round((r.y - base) / pitchPx) : 0);
    const perRow = expRows.map((er, i) => ({ ...er, decoded: 0 }));
    // align: try offsets 0..3 for the first found row and keep the one that never exceeds expected counts
    let best = null;
    for (let off = 0; off < 6; off++) {
      const tmp = perRow.map((r) => ({ ...r, decoded: 0 }));
      let okAlign = true;
      for (const r of rowsFound) {
        const idx = firstIdxGuess(r) + off;
        if (!tmp[idx]) {
          okAlign = false;
          break;
        }
        tmp[idx].decoded += r.n;
      }
      if (okAlign && tmp.every((r) => r.decoded <= r.n)) {
        best = tmp;
        break;
      }
    }
    const res = { job: job.name, status: st.button, labelsOnSheet1: expected.length, decodedFromPdf: found.length, payloads: [...new Set(found.map((f) => f.data))], rows: best || perRow, rowsFoundRaw: best ? undefined : rowsFound };
    out.push(res);
    console.log(job.name, "| sheet-1 QR:", expected.length, "| decoded from PDF render:", found.length, "| payloads:", JSON.stringify(res.payloads));
    if (best) for (const r of best) if (r.decoded !== r.n) console.log(`   row y=${r.yMm} mm: ${r.decoded}/${r.n} decoded | svg top frac ${r.svgTopFrac} px, bottom frac ${r.svgBottomFrac} px, margin ${r.margin}, svg ${r.svgPx} px`);
    if (!best) console.log("   (row alignment failed)", JSON.stringify(rowsFound.map((r) => [Math.round(r.y / PXMM), r.n])));
  }
  fs.writeFileSync(`${L.OUT}/r2-fill-sheet${only ? "-" + only.join("_") : ""}.json`, JSON.stringify(out, null, 1));
  await plain.close();
  await viewer.close();
})();
