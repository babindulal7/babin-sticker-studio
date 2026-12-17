const L = require("./lib.cjs"); const fs = require("fs");
(async () => {
  const browser = await L.launch();
  for (const file of ["r2-barcode-warning.html", "r2-quality-warning.html", "r2-barcode-dark.html", "r2-quality-light.html"]) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1200 } });
    await ctx.addInitScript(() => { window.print = () => {}; window.close = () => {}; });
    const page = await ctx.newPage(); await page.setContent(fs.readFileSync(`${L.OUT}/${file}`, "utf8"), { waitUntil: "load" }); await page.emulateMedia({ media: "print" });
    const r = await page.evaluate(() => [...document.querySelectorAll('[data-template-id="t1"]')].map((el) => {
      const svg = el.querySelector('svg[aria-label="Scan QR"]'); if (!svg) return { sku: el.dataset.sku, qr: false };
      const b = svg.getBoundingClientRect(), p = svg.parentElement.getBoundingClientRect(), f = el.getBoundingClientRect(); const mm = (v) => Math.round((v / (96 / 25.4)) * 1000) / 1000;
      const kids = [...svg.parentElement.parentElement.children].map((c) => mm(c.getBoundingClientRect().width));
      return { sku: el.dataset.sku, svg: [mm(b.width), mm(b.height)], box: [mm(p.width), mm(p.height)], boxStyle: svg.parentElement.getAttribute("style").slice(0, 160), boxRightBeyondLabel: mm(p.right - f.right), svgBeyondBox: [mm(b.right - p.right), mm(b.bottom - p.bottom)], vb: svg.getAttribute("viewBox"), kids };
    }));
    console.log(file); for (const x of r) console.log("  ", JSON.stringify(x));
    await ctx.close();
  }
  await browser.close();
})();
