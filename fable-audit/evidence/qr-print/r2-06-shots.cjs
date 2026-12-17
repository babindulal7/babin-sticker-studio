// Screenshots chosen labels out of a saved print document. Targets come from a JSON file: [[tid, sku, theme?], ...]
const L = require("./lib.cjs");
const fs = require("fs");
(async () => {
  const [file, prefix, targetsFile] = process.argv.slice(2);
  const want = JSON.parse(fs.readFileSync(`${L.OUT}/${targetsFile}`, "utf8"));
  const browser = await L.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: 8 });
  await ctx.addInitScript(() => {
    window.print = () => {};
    window.close = () => {};
  });
  const page = await ctx.newPage();
  await page.setContent(fs.readFileSync(`${L.OUT}/${file}`, "utf8"), { waitUntil: "load" });
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready);
  for (const [tid, sku, theme] of want) {
    const hs = await page.$$(`[data-template-id="${tid}"][data-sku="${sku}"]${theme ? `[data-theme="${theme}"]` : ""}`);
    if (!hs.length) {
      console.log("not found", tid, sku);
      continue;
    }
    const box = await hs[0].boundingBox();
    const name = `${prefix}-${tid}-${sku.replace(/[^A-Za-z0-9]+/g, "_")}.png`;
    await page.screenshot({ path: `${L.OUT}/${name}`, fullPage: true, clip: { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: box.height + 8 } });
    console.log(name, JSON.stringify(box));
  }
  await browser.close();
})();
