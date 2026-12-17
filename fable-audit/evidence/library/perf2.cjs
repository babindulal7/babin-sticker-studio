// Select-all latency and scroll/incremental rendering at 100 / 1,000 / 5,000 items. 3 samples each.
const L = require("./lib.cjs"); const fs = require("fs");
const cats = ["Camera", "Lens", "Lighting", "Battery / Power", "Monitor", "Audio", "Accessories"];
const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: "s" + i.toString(36).padStart(7, "0"), name: `Synthetic ${cats[i % 7]} unit ${i}`, shortName: "", category: cats[i % 7], subcategory: "", sku: `SYN-${String(i).padStart(5, "0")}`, quantity: "1", serial_number: `SN${String(i).padStart(6, "0")}`, cableLength: "", qr_url: "", department: "", notes: "batch import", software_id: "", status: "", isPrinted: i % 3 === 0, entityType: "equipment_product" }));
const rowSel = "[data-testid=library-content] tbody tr";
(async () => {
  const b = await L.launch(); const out = {};
  for (const n of [100, 1000, 5000]) {
    const seedItems = JSON.stringify(mk(n)); out[n] = [];
    for (let s = 0; s < 3; s++) {
      const m = {}; const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
      await page.addInitScript((v) => { if (!sessionStorage.getItem("__s")) { localStorage.setItem("babin_sticker_items", v); sessionStorage.setItem("__s", "1"); } }, seedItems);
      await page.goto(L.URL); await page.locator(rowSel).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(1200);
      m.selectAllMs = await page.evaluate(async (n) => {
        const cb = document.querySelector("[data-testid=library-content] thead input[type=checkbox]"); if (!cb) return "no checkbox";
        const t = performance.now(); cb.click();
        return await new Promise((res) => { const tick = () => { const st = [...document.querySelectorAll("[role=status]")].find((e) => /selected/.test(e.textContent)); if (st && st.textContent.includes(String(n))) requestAnimationFrame(() => res(+(performance.now() - t).toFixed(1))); else if (performance.now() - t > 30000) res("timeout:" + (st?.textContent || "")); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      }, n);
      m.selectedStatus = await page.evaluate(() => [...document.querySelectorAll("[role=status]")].find((e) => /selected/.test(e.textContent))?.textContent);
      m.checkedDomRows = await page.evaluate((s) => [...document.querySelectorAll(s)].filter((tr) => tr.querySelector("input[type=checkbox]")?.checked).length, rowSel);
      if (s === 0) { const del = page.getByRole("region", { name: "Selection actions" }).getByRole("button", { name: "Delete", exact: true }); if (await del.count()) { await del.click(); m.deleteDialog = (await page.getByRole("dialog").innerText()).replace(/\s+/g, " "); await page.getByRole("button", { name: "Keep items" }).click(); } else m.deleteDialog = "Delete not directly in bar"; }
      m.deselectAllMs = await page.evaluate(async () => { const cb = document.querySelector("[data-testid=library-content] thead input[type=checkbox]"); const t = performance.now(); cb.click(); return await new Promise((res) => { const tick = () => { const st = [...document.querySelectorAll("[role=status]")].find((e) => /\d+ selected/.test(e.textContent)); if (!st) res(+(performance.now() - t).toFixed(1)); else if (performance.now() - t > 30000) res(-1); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); });
      // scroll to end: incremental rendering
      const ts = Date.now(); let prev = -1, cur = await page.locator(rowSel).count(), steps = 0; const stepMs = [];
      while (cur !== prev && steps < 80) { prev = cur; const t1 = Date.now(); await page.evaluate(() => { const el = document.querySelector(".lib-scroll > .ui-table-wrap"); el.scrollTop = el.scrollHeight; }); await page.waitForFunction(({ s, prev }) => document.querySelectorAll(s).length !== prev, { s: rowSel, prev }, { timeout: 2500 }).catch(() => {}); stepMs.push(Date.now() - t1); cur = await page.locator(rowSel).count(); steps++; }
      stepMs.pop();
      m.scrollToEnd = { loadMoreSteps: steps - 1, totalMs: Date.now() - ts - 2500, domRowsFinal: cur, domNodes: await page.evaluate(() => document.querySelectorAll("*").length), lastStepMs: stepMs.slice(-3) };
      m.heapAllRowsMB = await page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
      m.framesAllRows = await page.evaluate(async () => { const el = document.querySelector(".lib-scroll > .ui-table-wrap"); const d = []; let last = performance.now(); for (let i = 0; i < 60; i++) { el.scrollTop = Math.max(0, el.scrollTop - 900); await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); d.push(now - last); last = now; } d.sort((a, b) => a - b); return { medianMs: +d[30].toFixed(1), p95Ms: +d[56].toFixed(1), maxMs: +d[59].toFixed(1) }; });
      // search + select-all with all rows mounted
      m.searchAllRowsMountedMs = await page.evaluate(async ({ target, rowSel }) => { const input = document.querySelector("input[aria-label='Search library']"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; const t = performance.now(); set.call(input, target); input.dispatchEvent(new Event("input", { bubbles: true })); return await new Promise((res) => { const tick = () => { const rows = document.querySelectorAll(rowSel); if (rows.length === 1) res(+(performance.now() - t).toFixed(1)); else if (performance.now() - t > 60000) res(-1); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); }, { target: `SYN-${String(n - 1).padStart(5, "0")}`, rowSel });
      out[n].push(m); console.log(n, s, JSON.stringify(m)); await ctx.close();
    }
  }
  fs.writeFileSync(L.path.join(L.DIR, "perf2-results.json"), JSON.stringify(out, null, 2)); await b.close();
})();
