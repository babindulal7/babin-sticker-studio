// Import preview timing for a 5,000-row CSV (3 samples), storage quota behaviour, backup round trip.
const L = require("./lib.cjs"); const fs = require("fs"); const R = { import5000: [] };
const storage = (page) => page.evaluate(() => { let total = 0; const per = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const len = localStorage.getItem(k).length; per[k] = len; total += len + k.length; } return { totalChars: total, per }; });
const heap = (page) => page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
const alerts = (page) => page.evaluate(() => [...document.querySelectorAll("[role=alert]")].map((a) => a.innerText.replace(/\s+/g, " ").slice(0, 300)));
const part = process.argv[2] || "ABCD";
(async () => {
  const b = await L.launch();
  if (part.includes("A")) for (let s = 0; s < 3; s++) {
    const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const m = {};
    await L.nav(page, /Import/);
    let t = Date.now(); await page.getByTestId("inventory-file-input").setInputFiles(L.path.join(L.DIR, "inputs", "big-5000.csv"));
    await page.getByRole("heading", { name: "Map columns" }).waitFor({ timeout: 120000 }); m.parseToMapMs = Date.now() - t;
    t = Date.now(); await page.getByRole("button", { name: /Analyze & Preview/ }).click();
    await page.getByRole("heading", { name: "Import validation and diff preview" }).waitFor({ timeout: 180000 });
    await page.locator(".imp-table tbody tr").first().waitFor({ timeout: 180000 }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    m.analyzeToPreviewMs = Date.now() - t;
    m.previewDomRows = await page.locator(".imp-table tbody tr").count(); m.domNodes = await page.evaluate(() => document.querySelectorAll("*").length); m.heapMB = await heap(page);
    // untick one row: time until button count changes
    m.untickOneRowMs = await page.evaluate(async () => { const cb = document.querySelector(".imp-table tbody input[type=checkbox]"); const btn = [...document.querySelectorAll("button")].find((x) => /Confirm Safe Merge/.test(x.textContent)); const before = btn.textContent; const t = performance.now(); cb.click(); return await new Promise((res) => { const tick = () => { if (btn.textContent !== before) requestAnimationFrame(() => res(+(performance.now() - t).toFixed(1))); else if (performance.now() - t > 60000) res(-1); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); });
    m.previewSearchMs = await page.evaluate(async () => { const input = document.querySelector("input[aria-label='Search SKU or item name']"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; const t = performance.now(); set.call(input, "SYN-04999"); input.dispatchEvent(new Event("input", { bubbles: true })); return await new Promise((res) => { const tick = () => { if (document.querySelectorAll(".imp-table tbody tr").length === 1) res(+(performance.now() - t).toFixed(1)); else if (performance.now() - t > 60000) res(-1); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); });
    t = Date.now(); await page.getByRole("button", { name: /Confirm Safe Merge/ }).click();
    await page.getByText(/Successfully processed/).waitFor({ timeout: 180000 }); m.confirmToToastMs = Date.now() - t;
    m.toast = (await L.toasts(page))[0]; await page.waitForTimeout(2500);
    m.saveStatus = await page.getByTestId("save-status").innerText().catch(() => null); m.storage = await storage(page); m.heapAfterMB = await heap(page);
    if (s === 0) { await page.screenshot({ path: L.path.join(L.DIR, "shots", "perf-import-5000-done.png") });
      // re-import same file against 5,000-item library
      await L.nav(page, /Import/); t = Date.now(); await page.getByTestId("inventory-file-input").setInputFiles(L.path.join(L.DIR, "inputs", "big-5000.csv")); await page.getByRole("heading", { name: "Map columns" }).waitFor({ timeout: 120000 });
      await page.getByRole("button", { name: /Analyze & Preview/ }).click(); await page.locator(".imp-table tbody tr").first().waitFor({ timeout: 180000 }); m.reimportUploadToPreviewMs = Date.now() - t; m.reimportTiles = (await L.previewState(page)).tiles; }
    R.import5000.push(m); console.log("import5000", s, JSON.stringify(m)); await ctx.close();
  }
  if (part.includes("B")) { // quota
    const { ctx, page, logs } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const o = (R.quota18000 = {});
    try {
      await L.nav(page, /Import/); let t = Date.now(); await page.getByTestId("inventory-file-input").setInputFiles(L.path.join(L.DIR, "inputs", "big-18000.csv"));
      await page.getByRole("heading", { name: "Map columns" }).waitFor({ timeout: 180000 }); await page.getByRole("button", { name: /Analyze & Preview/ }).click();
      await page.locator(".imp-table tbody tr").first().waitFor({ timeout: 300000 }); o.uploadToPreviewMs = Date.now() - t; o.previewDomRows = await page.locator(".imp-table tbody tr").count();
      t = Date.now(); await page.getByRole("button", { name: /Confirm Safe Merge/ }).click(); await page.getByText(/Successfully processed/).waitFor({ timeout: 300000 }); o.confirmMs = Date.now() - t;
      await page.waitForTimeout(4000); o.toasts = await L.toasts(page); o.saveStatus = await page.getByTestId("save-status").innerText().catch(() => null); o.alerts = await alerts(page);
      o.libraryHeader = await page.locator("header, .app-header").first().innerText().catch(() => null);
      const st = await storage(page); o.storageTotalChars = st.totalChars; o.itemsCharsStored = st.per.babin_sticker_items; o.itemsStoredCount = ((await L.items(page)) || []).length;
      await page.screenshot({ path: L.path.join(L.DIR, "shots", "quota-18000-after-import.png") });
      const retry = page.getByRole("button", { name: "Try again" }); if (await retry.count()) { await retry.first().click(); await page.waitForTimeout(2000); o.afterTryAgain = { saveStatus: await page.getByTestId("save-status").innerText().catch(() => null), alerts: await alerts(page) }; }
      await page.reload(); await page.waitForTimeout(4000); o.afterReload = { title: await page.locator("#page-title").innerText().catch(() => null), itemsStoredCount: ((await L.items(page)) || []).length, text: (await page.locator("[data-testid=library-content]").innerText().catch(() => "")).slice(0, 120), alerts: await alerts(page) };
      await page.screenshot({ path: L.path.join(L.DIR, "shots", "quota-18000-after-reload.png") });
    } catch (e) { o.exception = String(e).slice(0, 400); }
    o.console = logs.filter((l) => /quota|storage|Storage/i.test(l)).slice(0, 3); console.log("quota", JSON.stringify(o)); await ctx.close();
  }
  if (part.includes("C")) { // backup round trip (small, tricky values)
    const src = [{ id: "i1", sku: "00123", name: "क्यामेरा Café 🎥", category: "Camera", quantity: "1", serial_number: "000456", qr_url: "https://shop.example/items/00123", qrToken: "7Kp4mN9xQ2aB", isPrinted: true, notes: "=1+1 \"quoted\"\nline2", needsReprint: true, preferredTemplates: ["t3"] }, { id: "i2", sku: "cam-a7s3", name: "Sony A7S III", category: "Drones", quantity: "3", isPrinted: false }];
    const o = (R.backupRoundTrip = {});
    try {
      const a = await L.open(b, { seed: { babin_sticker_items: JSON.stringify(src) } }); await a.page.getByText("00123").first().waitFor();
      await a.page.getByRole("button", { name: /settings/i }).first().click(); await a.page.getByRole("tab", { name: "Backup" }).click();
      const [dl] = await Promise.all([a.page.waitForEvent("download", { timeout: 20000 }), a.page.getByRole("button", { name: "Export Backup" }).click()]);
      const p = L.path.join(L.DIR, "backup-roundtrip.json"); await dl.saveAs(p); o.fileName = dl.suggestedFilename(); const bk = JSON.parse(fs.readFileSync(p, "utf8"));
      o.backupKeys = Object.keys(bk); o.itemsEqualInFile = JSON.stringify(bk.items) === JSON.stringify(src); await a.ctx.close();
      const c = await L.open(b); await c.page.getByText("CAM-FX3-01").first().waitFor();
      await c.page.getByRole("button", { name: /settings/i }).first().click(); await c.page.getByRole("tab", { name: "Backup" }).click();
      await c.page.locator("#backup-upload").setInputFiles(p); await c.page.getByText(/Valid backup file/).waitFor(); o.summary = (await c.page.getByText(/Valid backup file/).locator("xpath=ancestor::*[@role='alert' or contains(@class,'alert')][1]").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 400);
      await c.page.getByRole("button", { name: "Replace All Current Data" }).click(); await c.page.waitForTimeout(500);
      o.replaceDialog = (await c.page.getByRole("dialog").last().innerText()).replace(/\s+/g, " ").slice(0, 500);
      const ackBox = c.page.getByRole("dialog").last().getByRole("checkbox"); if (await ackBox.count()) await ackBox.first().check();
      await c.page.getByRole("dialog").last().getByRole("button", { name: /Replace/ }).last().click(); await c.page.waitForTimeout(2500);
      o.toasts = await L.toasts(c.page); const after = await L.items(c.page); o.itemsEqualAfterRestore = JSON.stringify(after) === JSON.stringify(src); if (!o.itemsEqualAfterRestore) o.after = after;
      await c.ctx.close();
    } catch (e) { o.exception = String(e).slice(0, 500); }
    console.log("backup", JSON.stringify(o));
  }
  fs.writeFileSync(L.path.join(L.DIR, `ui-perf-import-results-${part}.json`), JSON.stringify(R, null, 2)); await b.close();
})();
