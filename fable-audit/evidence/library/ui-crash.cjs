// Huge quantity import -> Library crash; persistence across reload; recovery paths.
const L = require("./lib.cjs"); const fs = require("fs"); const R = {};
const paste = async (page, text) => { await L.nav(page, /Import/); await page.getByLabel("Or paste rows from a spreadsheet").fill(text); await page.getByRole("button", { name: "Use pasted rows", exact: true }).click(); await page.getByRole("button", { name: /Analyze & Preview/ }).click(); await page.getByRole("heading", { name: "Import validation and diff preview" }).waitFor(); await page.getByRole("button", { name: /Confirm Safe Merge/ }).click(); await page.waitForTimeout(1500); };
const crashed = (page) => page.getByText("Something went wrong").count();
(async () => {
  const b = await L.launch();
  for (const qty of ["4294967295", "4294967296", "99999999999"]) {
    const { ctx, page, logs } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const o = (R[qty] = {});
    try {
      await paste(page, `Item Name\tSKU\tQuantity\nSynthetic Battery Pack\tBAT-HUGE\t${qty}\n`);
      o.toasts = await L.toasts(page); o.crashedAfterImport = await crashed(page);
      o.stored = (await L.items(page)).find((i) => i.sku === "BAT-HUGE")?.quantity;
      if (o.crashedAfterImport) {
        await page.getByRole("button", { name: "Try again" }).click(); await page.waitForTimeout(800); o.crashedAfterTryAgain = await crashed(page);
        await page.reload(); await page.waitForTimeout(2500); o.crashedAfterReload = await crashed(page);
        await page.screenshot({ path: L.path.join(L.DIR, "shots", `crash-qty-${qty}-after-reload.png`) });
        for (const p of ["Print Queue", "Designer", "Import", "Production"]) { await L.nav(page, new RegExp(p)); await page.waitForTimeout(800); o["page_" + p] = (await crashed(page)) ? "crashed" : "ok"; }
        // recovery by re-import with a sane quantity
        await paste(page, "Item Name\tSKU\tQuantity\nSynthetic Battery Pack\tBAT-HUGE\t2\n");
        o.recoveryToasts = await L.toasts(page); await page.waitForTimeout(500); o.crashedAfterFixImport = await crashed(page);
        o.storedAfterFix = (await L.items(page)).find((i) => i.sku === "BAT-HUGE")?.quantity;
      }
    } catch (e) { o.exception = String(e).slice(0, 300); }
    o.console = logs.filter((l) => /RangeError|ErrorBoundary/.test(l)).slice(0, 2).map((l) => l.slice(0, 160)); await ctx.close(); console.log(qty, JSON.stringify(o));
  }
  // large-but-valid-array quantities: responsiveness
  for (const qty of ["501", "100000", "2000000"]) {
    const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const o = (R["slow_" + qty] = {});
    try {
      const t = Date.now(); await paste(page, `Item Name\tSKU\tQuantity\nSynthetic Cable Drum\tCBL-MANY\t${qty}\n`);
      o.crashed = await crashed(page);
      const t1 = Date.now(); await page.getByRole("textbox", { name: "Search library" }).fill("CBL", { timeout: 60000 }); await page.waitForFunction(() => document.querySelectorAll("[data-testid=library-content] tbody tr").length === 1, null, { timeout: 60000 });
      o.searchMs = Date.now() - t1; o.totalMs = Date.now() - t;
      o.units = await page.locator("input[aria-label^='Units owned']").first().inputValue().catch(() => null);
      o.rowText = (await page.locator("[data-testid=library-content] tbody tr").first().innerText()).replace(/\s+/g, " ").slice(0, 200);
    } catch (e) { o.exception = String(e).slice(0, 300); }
    await ctx.close(); console.log("slow", qty, JSON.stringify(o));
  }
  fs.writeFileSync(L.path.join(L.DIR, "ui-crash-results.json"), JSON.stringify(R, null, 2)); await b.close();
})();
