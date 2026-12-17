// Post-processes the fill-sheet PDF renders: aligns the render to the page by its white rectangle, then for every QR on
// sheet 1 (position taken from the print HTML) (1) decodes a tight crop with jsQR and ZXing and (2) samples every module
// centre and compares it with the module matrix of the SVG, reporting wrong modules per edge row/column.
const L = require("./lib.cjs");
const fs = require("fs");
const { PNG } = require(L.NM + "pngjs");
const jsQR = require(L.NM + "jsqr");
const ZX = require(L.NM + "@zxing/library");
function zx(data, w, h) {
  const lum = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  const r = new ZX.QRCodeReader();
  const hints = new Map();
  hints.set(ZX.DecodeHintType.TRY_HARDER, true);
  try {
    return r.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.RGBLuminanceSource(lum, w, h))), hints).getText();
  } catch {
    return null;
  }
}
(async () => {
  const browser = await L.launch();
  const names = process.argv.slice(2);
  const out = [];
  for (const name of names) {
    const html = fs.readFileSync(`${L.OUT}/r2-fill-${name}.html`, "utf8");
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => {
      window.print = () => {};
      window.close = () => {};
    });
    const hp = await ctx.newPage();
    await hp.setContent(html, { waitUntil: "load" });
    await hp.emulateMedia({ media: "print" });
    const exp = await hp.evaluate(() => {
      const sheet = document.querySelector(".page-sheet");
      const sr = sheet.getBoundingClientRect();
      const mm = (v) => v / (96 / 25.4);
      return [...sheet.querySelectorAll('svg[aria-label="Scan QR"]')].map((svg) => {
        const r = svg.getBoundingClientRect();
        const host = svg.closest("[data-sku]");
        const hr = host.getBoundingClientRect();
        const dark = [...svg.querySelector("path").getAttribute("d").matchAll(/M(\d+),(\d+)h1v1h-1z/g)].map((m) => [+m[1], +m[2]]);
        return { sku: host.dataset.sku, x: mm(r.left - sr.left), y: mm(r.top - sr.top), w: mm(r.width), h: mm(r.height), vb: svg.viewBox.baseVal.width, dark, labelX: mm(hr.left - sr.left), labelY: mm(hr.top - sr.top), topPx: r.top - sr.top, bottomPx: r.bottom - sr.top, leftPx: r.left - sr.left, rightPx: r.right - sr.left, rot: /rotate/.test(host.firstElementChild.style.transform || "") };
      });
    });
    await ctx.close();
    const p = PNG.sync.read(fs.readFileSync(`${L.OUT}/pdfview-fill-${name}.png`));
    const isWhite = (x, y) => {
      const i = (p.width * y + x) * 4;
      return p.data[i] > 245 && p.data[i + 1] > 245 && p.data[i + 2] > 245;
    };
    const isPaper = (x, y) => {
      const i = (p.width * y + x) * 4;
      return !(Math.abs(p.data[i] - p.data[i + 1]) < 12 && Math.abs(p.data[i] - p.data[i + 2]) < 12 && p.data[i] > 25 && p.data[i] < 110); // viewer background is dark grey
    };
    // page bbox: the viewer background is a uniform dark grey; the page starts where it ends (page margin area is paper white)
    let x0 = 0;
    while (x0 < p.width && !isWhite(x0, 20)) x0++;
    let x1 = p.width - 1;
    while (x1 > 0 && !isWhite(x1, 20)) x1--;
    let y0 = 0;
    while (y0 < p.height && !isWhite(x0 + 30, y0)) y0++;
    const pxmm = (x1 - x0 + 1) / 210;
    const rows = [];
    for (const e of exp) {
      const pad = 0.9;
      const cx = Math.round(x0 + (e.x - pad) * pxmm),
        cy = Math.round(y0 + (e.y - pad) * pxmm),
        cw = Math.round((e.w + 2 * pad) * pxmm);
      if (cx < 0 || cy < 0 || cx + cw > p.width || cy + cw > p.height) {
        rows.push({ ...e, dark: undefined, skipped: "outside render" });
        continue;
      }
      const t = new Uint8ClampedArray(cw * cw * 4);
      for (let r = 0; r < cw; r++) {
        const s = ((cy + r) * p.width + cx) * 4;
        t.set(p.data.subarray(s, s + cw * 4), r * cw * 4);
      }
      const j = jsQR(t, cw, cw);
      const z = zx(t, cw, cw);
      // module sampling
      const set = new Set(e.dark.map(([a, b]) => `${a},${b}`));
      const mod = (e.w / e.vb) * pxmm;
      const ox = x0 + e.x * pxmm,
        oy = y0 + e.y * pxmm;
      const wrong = { total: 0, lastRow: 0, firstRow: 0, lastCol: 0, firstCol: 0 };
      const xs = e.dark.map((d) => d[0]),
        ys = e.dark.map((d) => d[1]);
      const minX = Math.min(...xs),
        maxX = Math.max(...xs),
        minY = Math.min(...ys),
        maxY = Math.max(...ys);
      if (!e.rot)
        for (let my = 0; my < e.vb; my++)
          for (let mx = 0; mx < e.vb; mx++) {
            const px = Math.round(ox + (mx + 0.5) * mod),
              py = Math.round(oy + (my + 0.5) * mod);
            const i = (p.width * py + px) * 4;
            const dark = p.data[i] < 128;
            if (dark !== set.has(`${mx},${my}`)) {
              wrong.total++;
              if (my === maxY) wrong.lastRow++;
              if (my === minY) wrong.firstRow++;
              if (mx === maxX) wrong.lastCol++;
              if (mx === minX) wrong.firstCol++;
            }
          }
      rows.push({ sku: e.sku, labelX: +e.labelX.toFixed(2), labelY: +e.labelY.toFixed(2), jsqr: j ? j.data : null, zxing: z, wrong, topFrac: +(e.topPx % 1).toFixed(3), bottomFrac: +(e.bottomPx % 1).toFixed(3), leftFrac: +(e.leftPx % 1).toFixed(3), rightFrac: +(e.rightPx % 1).toFixed(3), rot: e.rot });
      if (wrong.total > 3 && rows.filter((r) => r.saved).length < 2) {
        const o = new PNG({ width: cw, height: cw });
        o.data.set(t);
        fs.writeFileSync(`${L.OUT}/pdfqr-wrong-${name}-x${e.labelX.toFixed(0)}-y${e.labelY.toFixed(0)}.png`, PNG.sync.write(o));
        rows[rows.length - 1].saved = true;
      }
    }
    const n = rows.filter((r) => !r.skipped).length;
    const sum = {
      name,
      pageOriginPx: [x0, y0],
      pxPerMm: +pxmm.toFixed(3),
      codes: n,
      jsqrDecoded: rows.filter((r) => r.jsqr).length,
      zxingDecoded: rows.filter((r) => r.zxing).length,
      eitherDecoded: rows.filter((r) => r.jsqr || r.zxing).length,
      wrongPayload: rows.filter((r) => (r.jsqr && !r.jsqr.includes(r.sku)) || (r.zxing && !r.zxing.includes(r.sku))).length,
      codesWithWrongModules: rows.filter((r) => r.wrong && r.wrong.total > 0).length,
      codesMissingLastRow: rows.filter((r) => r.wrong && r.wrong.lastRow >= 5).length,
      codesMissingLastCol: rows.filter((r) => r.wrong && r.wrong.lastCol >= 5).length,
      codesMissingFirstRow: rows.filter((r) => r.wrong && r.wrong.firstRow >= 5).length,
      codesMissingFirstCol: rows.filter((r) => r.wrong && r.wrong.firstCol >= 5).length,
      rotated: rows.filter((r) => r.rot).length,
    };
    console.log(JSON.stringify(sum));
    // by sheet row: how many codes lose their last module row
    const byY = {};
    for (const r of rows.filter((r) => r.wrong)) {
      const k = r.labelY;
      const e = (byY[k] = byY[k] || { n: 0, lastRow: 0, lastCol: 0, undecoded: 0, bottomFrac: r.bottomFrac, topFrac: r.topFrac });
      e.n++;
      if (r.wrong.lastRow >= 5) e.lastRow++;
      if (r.wrong.lastCol >= 5) e.lastCol++;
      if (!r.jsqr && !r.zxing) e.undecoded++;
    }
    const bad = Object.entries(byY).filter(([, e]) => e.lastRow || e.lastCol || e.undecoded);
    for (const [y, e] of bad.slice(0, 40)) console.log(`   label row y=${y} mm: ${e.n} codes, last module row lost on ${e.lastRow}, last column lost on ${e.lastCol}, undecoded by both ${e.undecoded} | svg top frac ${e.topFrac} bottom frac ${e.bottomFrac}`);
    out.push({ ...sum, rows });
  }
  fs.writeFileSync(`${L.OUT}/r2-fill-post.json`, JSON.stringify(out, null, 1));
  await browser.close();
})();
