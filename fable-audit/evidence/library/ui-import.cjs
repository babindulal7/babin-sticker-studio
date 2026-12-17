// Drives every synthetic input through the real import UI. Output: ui-import-results.json + shots/imp-*.png
const L = require("./lib.cjs"); const fs = require("fs");
const cases = fs.readdirSync(L.path.join(L.DIR, "inputs")).filter((f) => /^\d\d-/.test(f));
const only = process.argv[2];
(async () => {
  const b = await L.launch(); const out = {};
  for (const f of cases) {
    if (only && !f.startsWith(only)) continue;
    const r = (out[f] = {});
    const { ctx, page, logs } = await L.open(b);
    try {
      await page.getByText("CAM-FX3-01").first().waitFor();
      await L.nav(page, /Import/);
      await page.getByTestId("inventory-file-input").setInputFiles(L.path.join(L.DIR, "inputs", f));
      await Promise.race([page.getByRole("heading", { name: "Map columns" }).waitFor({ timeout: 15000 }), page.getByText("This file was not imported").waitFor({ timeout: 15000 })]).catch(() => {});
      r.fileError = await page.evaluate(() => { const t = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent === "This file was not imported"); return t ? t.closest("div[class]")?.parentElement?.textContent?.slice(0, 300) : null; });
      if (!(await page.getByRole("heading", { name: "Map columns" }).count())) { r.stage = "upload"; r.bodyHint = (await page.locator("[data-testid=import-content]").innerText()).slice(0, 400); await page.screenshot({ path: L.path.join(L.DIR, "shots", `imp-${f}.png`) }); continue; }
      r.lede = await page.locator(".imp-lede").innerText();
      r.map = (await L.mapState(page)).filter((m) => m.value || /Required/.test(m.status || ""));
      r.mapReason = await page.locator("#imp-map-reason").innerText().catch(() => null);
      const analyze = page.getByRole("button", { name: /Analyze & Preview/ });
      r.analyzeLabel = await analyze.innerText(); r.analyzeDisabled = await analyze.isDisabled();
      await page.screenshot({ path: L.path.join(L.DIR, "shots", `imp-${f}-map.png`) });
      if (r.analyzeDisabled) { r.stage = "map-blocked"; continue; }
      await analyze.click();
      await page.getByRole("heading", { name: "Import validation and diff preview" }).waitFor();
      r.preview = await L.previewState(page);
      await page.screenshot({ path: L.path.join(L.DIR, "shots", `imp-${f}-preview.png`), fullPage: true });
      const ack = page.getByRole("checkbox", { name: /I acknowledge duplicate SKUs/ });
      if (await ack.count()) await ack.check();
      const confirm = page.getByRole("button", { name: /Confirm Safe Merge/ });
      if (await confirm.isDisabled()) { r.stage = "preview-blocked"; continue; }
      await confirm.click(); await page.waitForTimeout(600);
      r.toasts = await L.toasts(page); r.confirmError = await page.evaluate(() => document.querySelector(".imp-footer-row")?.parentElement?.textContent?.match(/Nothing was imported[^.]*\.[^.]*\./)?.[0] || null);
      await page.waitForTimeout(500);
      const it = await L.items(page);
      r.itemsAfter = (it || []).filter((i) => !String(i.id).startsWith("demo-")).map((i) => { const { id, ...rest } = i; for (const k in rest) if (typeof rest[k] === "string" && rest[k].length > 200) rest[k] = rest[k].slice(0, 60) + `…(${rest[k].length} chars)`; return rest; });
      r.samplesAfter = (it || []).filter((i) => String(i.id).startsWith("demo-")).map((i) => ({ sku: i.sku, name: i.name, qr_url: i.qr_url, qrToken: i.qrToken, isPrinted: i.isPrinted, category: i.category }));
      r.queueAfter = ((await L.queue(page)) || []).map((q) => ({ sku: q.item?.sku, qty: q.qty ?? q.quantity, tpl: q.templateId }));
      r.stage = "done";
      await page.screenshot({ path: L.path.join(L.DIR, "shots", `imp-${f}-done.png`) });
    } catch (e) { r.exception = String(e).slice(0, 400); await page.screenshot({ path: L.path.join(L.DIR, "shots", `imp-${f}-EXC.png`) }).catch(() => {}); }
    finally { r.console = logs.slice(0, 5); await ctx.close(); }
  }
  fs.writeFileSync(L.path.join(L.DIR, only ? `ui-import-results-${only}.json` : "ui-import-results.json"), JSON.stringify(out, null, 2));
  await b.close();
  for (const [f, r] of Object.entries(out)) console.log(f, "=>", r.stage, r.exception || "", r.fileError ? "ERR:" + r.fileError.slice(0, 120) : "", r.preview ? r.preview.tiles.join("|") : "", (r.toasts || []).join(" / ").slice(0, 160));
})();
