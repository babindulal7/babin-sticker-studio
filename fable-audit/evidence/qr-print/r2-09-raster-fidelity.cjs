// For every QR in saved print documents: rasterise at 300 / 600 / 768 dpi (Chromium print-media render) and compare each
// module's centre pixel with the module matrix in the SVG path. Counts wrong modules. Also decodes with jsQR.
const L = require("./lib.cjs"); const fs = require("fs");
const { PNG } = require(L.NM + "pngjs"); const jsQR = require(L.NM + "jsqr");
(async () => {
  const browser = await L.launch(); const rows = [];
  for (const file of process.argv.slice(2)) for (const dpi of [203, 300, 600, 768]) {
    const scale = dpi / 96;
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: scale });
    await ctx.addInitScript(() => { window.print = () => {}; window.close = () => {}; });
    const page = await ctx.newPage(); await page.setContent(fs.readFileSync(`${L.OUT}/${file}`, "utf8"), { waitUntil: "load" }); await page.emulateMedia({ media: "print" });
    const list = await page.evaluate(() => [...document.querySelectorAll('svg[aria-label="Scan QR"]')].map((svg) => { const host = svg.closest("[data-sku]") || svg.closest(".roll-label"); const s = svg.getBoundingClientRect(); const p = svg.parentElement.getBoundingClientRect();
      const dark = [...svg.querySelector("path").getAttribute("d").matchAll(/M(\d+),(\d+)h1v1h-1z/g)].map((m) => [+m[1], +m[2]]);
      return { sku: host.getAttribute("data-sku"), tid: host.getAttribute("data-template-id"), theme: host.getAttribute("data-theme"), total: svg.viewBox.baseVal.width, dark, fracX: Math.round(((s.left + scrollX) % 1) * 1000) / 1000, fracY: Math.round(((s.top + scrollY) % 1) * 1000) / 1000,
        svg: { x: s.left + scrollX, y: s.top + scrollY, width: s.width, height: s.height }, box: { x: p.left + scrollX, y: p.top + scrollY, width: p.width, height: p.height }, rot: /rotate/.test(svg.closest("[data-sku]")?.firstElementChild?.style.transform || "") }; }));
    for (const q of list) {
      const buf = await page.screenshot({ clip: q.svg, fullPage: true, type: "png" }); const png = PNG.sync.read(buf);
      const set = new Set(q.dark.map(([x, y]) => `${x},${y}`)); let wrong = 0; const mod = png.width / q.total;
      if (!q.rot) for (let y = 0; y < q.total; y++) for (let x = 0; x < q.total; x++) { const px = Math.min(png.width - 1, Math.floor((x + 0.5) * mod)), py = Math.min(png.height - 1, Math.floor((y + 0.5) * (png.height / q.total))); const i = (png.width * py + px) * 4; const isDark = png.data[i] < 128; if (isDark !== set.has(`${x},${y}`)) wrong++; }
      const pad = 2; const buf2 = await page.screenshot({ clip: { x: q.box.x - pad, y: q.box.y - pad, width: q.box.width + 2 * pad, height: q.box.height + 2 * pad }, fullPage: true, type: "png" }); const p2 = PNG.sync.read(buf2);
      const j = jsQR(new Uint8ClampedArray(p2.data.buffer, p2.data.byteOffset, p2.data.length), p2.width, p2.height);
      rows.push({ file, dpi, sku: q.sku, tid: q.tid, theme: q.theme, modules: q.total, pxPerModule: Math.round(mod * 100) / 100, wrongModules: q.rot ? "rotated-not-sampled" : wrong, decoded: j ? j.data : null, fracX: q.fracX, fracY: q.fracY, rot: q.rot });
    }
    await ctx.close();
  }
  fs.writeFileSync(`${L.OUT}/r2-raster-fidelity.json`, JSON.stringify(rows, null, 1));
  const bad = rows.filter((r) => r.wrongModules > 0 || r.decoded == null);
  console.log("codes x dpi", rows.length, "with wrong modules or undecoded:", bad.length);
  for (const r of bad) console.log(JSON.stringify(r));
  const by = {}; for (const r of rows) { by[r.dpi] = by[r.dpi] || { n: 0, wrong: 0, undecoded: 0 }; by[r.dpi].n++; if (r.wrongModules > 0) by[r.dpi].wrong++; if (r.decoded == null) by[r.dpi].undecoded++; } console.log(JSON.stringify(by));
  await browser.close();
})();
