const L = require("./lib.cjs"); const { chromium } = require(L.NM + "playwright");
(async () => {
  const browser = await L.launch();
  for (const [name, queue, items] of [["null-entry", [null, { item: { id: "a", sku: "OK-01", name: "Fine", category: "Camera" }, templateId: "t3", qty: 1, options: {} }], null],
     ["stale-snapshot", [{ item: { id: "a1", sku: "OLD-SKU-01", name: "Old name", category: "Camera" }, templateId: "t3", qty: 1, options: {} }], [{ id: "a1", sku: "NEW-SKU-01", name: "New name", category: "Camera", quantity: 1 }]]]) {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
    await ctx.addInitScript(({ q, items }) => { if (!sessionStorage.getItem("s")) { localStorage.setItem("babin_sticker_queue", JSON.stringify(q)); localStorage.setItem("babin_sticker_page", JSON.stringify("print")); if (items) localStorage.setItem("babin_sticker_items", JSON.stringify(items)); sessionStorage.setItem("s", "1"); } }, { q: queue, items });
    const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(String(e).slice(0, 200))); page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
    await page.goto("http://127.0.0.1:4400/"); await page.waitForTimeout(3500);
    await page.screenshot({ path: `${L.OUT}/r2-ui-E10-${name}.png` });
    console.log(name, JSON.stringify({ body: (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 700), errs: errs.slice(0, 3), stored: await page.evaluate(() => localStorage.getItem("babin_sticker_queue").slice(0, 200)) }));
    if (name === "null-entry") { await page.reload(); await page.waitForTimeout(3000); console.log(" after reload:", (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300));
      const btns = await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.innerText.trim()).filter(Boolean).slice(0, 12)); console.log(" buttons:", JSON.stringify(btns)); }
    await ctx.close();
  }
  await browser.close();
})();
