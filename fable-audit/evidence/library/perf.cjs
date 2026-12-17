// Library performance at 100 / 1,000 / 5,000 seeded items. 3 samples each, fresh context per sample.
const L = require("./lib.cjs"); const fs = require("fs");
const cats = ["Camera", "Lens", "Lighting", "Battery / Power", "Monitor", "Audio", "Accessories"];
const TOK = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const tok = (i) => { let s = "", n = i + 58 ** 7; for (let k = 0; k < 12; k++) { s += TOK[n % 58]; n = Math.floor(n / 58) + k * 7; } return s; };
const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: "s" + i.toString(36).padStart(7, "0"), name: `Synthetic ${cats[i % 7]} unit ${i}`, shortName: "", category: cats[i % 7], subcategory: "", sku: `SYN-${String(i).padStart(5, "0")}`, quantity: "1", serial_number: `SN${String(i).padStart(6, "0")}`, cableLength: "", qr_url: "", department: "", notes: "batch import", software_id: "", status: "", isPrinted: i % 3 === 0, qrToken: tok(i), entityType: "equipment_product" }));
const rowSel = "[data-testid=library-content] tbody tr";
(async () => {
  const b = await L.launch(); const out = {};
  for (const n of [100, 1000, 5000]) {
    const seedItems = JSON.stringify(mk(n)); const res = (out[n] = { seedBytes: seedItems.length, samples: [] });
    for (let s = 0; s < 3; s++) {
      const m = {};
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
      await page.addInitScript((v) => { if (!sessionStorage.getItem("__s")) { localStorage.setItem("babin_sticker_items", v); sessionStorage.setItem("__s", "1"); } }, seedItems);
      const t0 = Date.now(); await page.goto(L.URL);
      await page.locator(rowSel).first().waitFor({ timeout: 120000 });
      await page.getByRole("textbox", { name: "Search library" }).waitFor();
      m.loadToRowsMs = Date.now() - t0;
      m.navTiming = await page.evaluate(() => { const e = performance.getEntriesByType("navigation")[0]; return { dcl: Math.round(e.domContentLoadedEventEnd), load: Math.round(e.loadEventEnd) }; });
      await page.waitForTimeout(1500);
      m.domRowsInitial = await page.locator(rowSel).count();
      m.domNodes = await page.evaluate(() => document.querySelectorAll("*").length);
      m.heapMB = await page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
      // search latency: unique query -> wait until exactly one row
      const target = `SYN-${String(n - 1).padStart(5, "0")}`;
      m.searchMs = await page.evaluate(async ({ target, rowSel }) => {
        const input = document.querySelector("input[aria-label='Search library']") || [...document.querySelectorAll("input")].find((i) => /search library/i.test(i.getAttribute("aria-label") || i.placeholder || ""));
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        const t = performance.now(); set.call(input, target); input.dispatchEvent(new Event("input", { bubbles: true }));
        return await new Promise((res) => { const tick = () => { const rows = document.querySelectorAll(rowSel); if (rows.length === 1 && rows[0].textContent.includes(target)) res(+(performance.now() - t).toFixed(1)); else if (performance.now() - t > 30000) res(-1); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      }, { target, rowSel });
      // clear search -> rows back
      m.clearSearchMs = await page.evaluate(async ({ rowSel }) => {
        const input = document.querySelector("input[aria-label='Search library']");
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        const t = performance.now(); set.call(input, ""); input.dispatchEvent(new Event("input", { bubbles: true }));
        return await new Promise((res) => { const tick = () => { if (document.querySelectorAll(rowSel).length > 1) res(+(performance.now() - t).toFixed(1)); else if (performance.now() - t > 30000) res(-1); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      }, { rowSel });
      // keystroke-by-keystroke typing (real key events), total time for 9 chars until 1 row
      const box = page.getByRole("textbox", { name: "Search library" }); await box.click();
      const tk = Date.now(); await page.keyboard.type(target, { delay: 0 });
      await page.waitForFunction(({ rowSel, target }) => { const r = document.querySelectorAll(rowSel); return r.length === 1 && r[0].textContent.includes(target); }, { rowSel, target }, { timeout: 30000 });
      m.type9charsMs = Date.now() - tk; await box.fill(""); await page.waitForFunction((rowSel) => document.querySelectorAll(rowSel).length > 1, rowSel);
      // select all
      m.selectAllMs = await page.evaluate(async (n) => {
        const cb = [...document.querySelectorAll("input[type=checkbox]")].find((c) => /Select all/.test(c.getAttribute("aria-label") || ""));
        if (!cb) return "no select-all checkbox";
        const t = performance.now(); cb.click();
        return await new Promise((res) => { const tick = () => { const st = [...document.querySelectorAll("[role=status]")].find((e) => /selected/.test(e.textContent)); if (st && st.textContent.includes(String(n))) res(+(performance.now() - t).toFixed(1)); else if (performance.now() - t > 30000) res("timeout:" + (st?.textContent || "")); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      }, n);
      m.selectedStatus = await page.evaluate(() => [...document.querySelectorAll("[role=status]")].find((e) => /selected/.test(e.textContent))?.textContent);
      await page.keyboard.press("Escape");
      // scroll to bottom repeatedly; count DOM rows and time
      const ts = Date.now(); let prev = -1, cur = await page.locator(rowSel).count(), steps = 0;
      while (cur !== prev && steps < 80) { prev = cur; await page.evaluate(() => { const el = document.querySelector(".lib-scroll"); if (el) el.scrollTop = el.scrollHeight; }); await page.waitForTimeout(250); cur = await page.locator(rowSel).count(); steps++; }
      m.scrollToEnd = { steps, ms: Date.now() - ts, domRowsFinal: cur, domNodes: await page.evaluate(() => document.querySelectorAll("*").length) };
      m.heapAfterScrollMB = await page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
      // frame time proxy while scrolling up with all rows mounted
      m.frames = await page.evaluate(async () => { const el = document.querySelector(".lib-scroll"); const d = []; let last = performance.now(); for (let i = 0; i < 60; i++) { el.scrollTop = Math.max(0, el.scrollTop - 600); await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); d.push(now - last); last = now; } d.sort((a, b) => a - b); return { medianMs: +d[30].toFixed(1), p95Ms: +d[56].toFixed(1), maxMs: +d[59].toFixed(1) }; });
      m.storage = await page.evaluate(() => { let total = 0; const per = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const len = localStorage.getItem(k).length; per[k] = len; total += len + k.length; } return { totalChars: total, itemsChars: per.babin_sticker_items }; });
      res.samples.push(m); console.log(n, s, JSON.stringify(m)); await ctx.close();
    }
  }
  fs.writeFileSync(L.path.join(L.DIR, "perf-results.json"), JSON.stringify(out, null, 2)); await b.close();
})();
