const L = require("./lib.cjs"); const fs = require("fs"); const { PNG } = require(L.NM + "pngjs"); const ZX = require(L.NM + "@zxing/library");
(async () => {
  const browser = await L.launch();
  for (const scale of [3.125, 6.25, 8]) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: scale }); await ctx.addInitScript(() => { window.print = () => {}; });
    const page = await ctx.newPage(); await page.setContent(fs.readFileSync(`${L.OUT}/r2-barcode-light.html`, "utf8"), { waitUntil: "load" }); await page.emulateMedia({ media: "print" });
    for (const [tid, sku] of [["t1l", "000123"], ["tc", "000123"], ["t3", "000123"]]) {
      const info = await page.evaluate(([tid, sku]) => { const el = document.querySelector(`[data-template-id="${tid}"][data-sku="${sku}"]`); const svg = el.querySelector('svg[aria-label^="Barcode"]'); const r = svg.getBoundingClientRect(); const rects = [...svg.querySelectorAll("g rect")]; return { clip: { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }, bars: rects.length, vb: svg.getAttribute("viewBox"), w: svg.getAttribute("width"), rot: /rotate/.test(el.firstElementChild.style.transform || "") }; }, [tid, sku]);
      const buf = await page.screenshot({ clip: info.clip, fullPage: true }); const png = PNG.sync.read(buf); if (scale === 8) fs.writeFileSync(`${L.OUT}/shot-barcode-${tid}-000123.png`, buf);
      const lum = new Uint8ClampedArray(png.width * png.height); for (let i = 0; i < lum.length; i++) lum[i] = png.data[i * 4];
      let res = null; try { const rd = new ZX.Code128Reader(); res = new ZX.MultiFormatReader(); const h = new Map(); h.set(ZX.DecodeHintType.POSSIBLE_FORMATS, [ZX.BarcodeFormat.CODE_128]); h.set(ZX.DecodeHintType.TRY_HARDER, true); res.setHints(h); res = res.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.RGBLuminanceSource(lum, png.width, png.height)))).getText(); } catch (e) { res = null; }
      console.log(scale, tid, sku, JSON.stringify(info), "->", res);
    }
    await ctx.close();
  }
  await browser.close();
})();
