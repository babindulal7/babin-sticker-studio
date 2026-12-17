const L = require("./lib.cjs"); const fs = require("fs");
const { PNG } = require(L.NM + "pngjs"); const jsQR = require(L.NM + "jsqr");
(async () => {
  const browser = await L.launch();
  for (const [file, sku] of [["r2-barcode-warning.html", "CAM-FX3-01"], ["r2-quality-warning.html", "CAM-FX3-01"], ["r2-barcode-warning.html", "FX3-01"], ["r2-barcode-dark.html", "CAM-FX3-01"]]) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: 8 });
    await ctx.addInitScript(() => { window.print = () => {}; window.close = () => {}; });
    const page = await ctx.newPage(); await page.setContent(fs.readFileSync(`${L.OUT}/${file}`, "utf8"), { waitUntil: "load" }); await page.emulateMedia({ media: "print" });
    const info = await page.evaluate((sku) => { const el = document.querySelector(`[data-template-id="t1"][data-sku="${sku}"]`); const svg = el.querySelector('svg[aria-label="Scan QR"]'); const r = svg.parentElement.getBoundingClientRect(); const s = svg.getBoundingClientRect();
      return { box: { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }, svg: { x: s.left + scrollX, y: s.top + scrollY, width: s.width, height: s.height }, d: svg.querySelector("path").getAttribute("d").length, dHash: [...svg.querySelector("path").getAttribute("d")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) }; }, sku);
    const res = {};
    for (const pad of [-0.5, 0, 2, 5.7, 12]) { for (const base of ["box", "svg"]) { const b = info[base]; const clip = { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad };
      const buf = await page.screenshot({ clip, fullPage: true, type: "png" }); const png = PNG.sync.read(buf); const j = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), png.width, png.height); res[`${base}${pad}`] = j ? j.data : null;
      if (pad === 0 && base === "box") fs.writeFileSync(`${L.OUT}/shot-t1dbg-${file.replace(".html", "")}-${sku}.png`, buf); } }
    console.log(file, sku, info.d, info.dHash, JSON.stringify(res));
    await ctx.close();
  }
  await browser.close();
})();
