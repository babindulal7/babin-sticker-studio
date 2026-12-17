// Library operations and integrity through the real UI. Output: ui-library-results.json + shots/lib-*.png
const L = require("./lib.cjs"); const fs = require("fs");
const R = {}; const shot = (page, n) => page.screenshot({ path: L.path.join(L.DIR, "shots", `lib-${n}.png`) });
const rowSel = "[data-testid=library-content] tbody tr";
const skus = (page) => page.evaluate((s) => [...document.querySelectorAll(s)].map((tr) => tr.querySelector(".lib-sku, [class*=sku]")?.textContent || tr.textContent.slice(0, 40)), rowSel);
const selStatus = (page) => page.evaluate(() => [...document.querySelectorAll("[role=status]")].find((e) => /selected/.test(e.textContent))?.textContent || null);
const step = async (name, fn) => { try { R[name] = await fn(); } catch (e) { R[name] = { exception: String(e).slice(0, 500) }; } console.log(name, JSON.stringify(R[name]).slice(0, 900)); };
const paste = async (page, text, { ack, mode } = {}) => {
  await L.nav(page, /Import/);
  await page.getByLabel("Or paste rows from a spreadsheet").fill(text);
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  if (mode) await page.getByTestId("import-qr-link-mode").selectOption(mode);
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("heading", { name: "Import validation and diff preview" }).waitFor();
  const pv = await L.previewState(page);
  if (ack) await page.getByRole("checkbox", { name: /I acknowledge duplicate SKUs/ }).check();
  return pv;
};
const confirm = async (page) => { await page.getByRole("button", { name: /Confirm Safe Merge/ }).click(); await page.waitForTimeout(900); return L.toasts(page); };
const mkSeed = (items, extra = {}) => ({ babin_sticker_items: JSON.stringify(items), ...extra });
const base = [
  { id: "i1", sku: "00123", name: "Sony FX3 Body", category: "Camera", quantity: "1", serial_number: "000456", qr_url: "https://shop.example/items/00123", isPrinted: true, notes: "hand note" },
  { id: "i2", sku: "cam-a7s3", name: "Sony A7S III", category: "Camera", quantity: "1", qr_url: "http://legacy.example/a7s3", isPrinted: true },
  { id: "i3", sku: "LGT-001", name: "Aputure 300d", category: "Lighting", quantity: "2", qr_url: "", isPrinted: false },
  { id: "i4", sku: "NP-001", name: "क्यामेरा सोनी", category: "Drones", quantity: "1", isPrinted: false },
  { id: "i5", sku: "MON-7", name: "SmallHD 702 Monitor", category: "Monitor", quantity: "1", isPrinted: false },
  { id: "i6", sku: "10", name: "Item ten", category: "Other", quantity: "1" }, { id: "i7", sku: "9", name: "Item nine", category: "Other", quantity: "1" }, { id: "i8", sku: "009", name: "Item zero-nine", category: "Other", quantity: "1" },
];
(async () => {
  const b = await L.launch();
  // --- A. empty library
  await step("A_emptyLibrary", async () => { const { ctx, page } = await L.open(b, { seed: mkSeed([]) }); await page.waitForTimeout(1500); const t = await page.locator("[data-testid=library-content]").innerText(); await shot(page, "A-empty"); await ctx.close(); return t.slice(0, 400); });
  // --- B. search / filter / sort / selection
  {
    const { ctx, page, logs } = await L.open(b, { seed: mkSeed(base) });
    await page.locator(rowSel).first().waitFor();
    const search = page.getByRole("textbox", { name: "Search library" });
    const q = async (s) => { await search.fill(s); await page.waitForTimeout(500); return (await page.locator(rowSel).count()) + " rows: " + (await page.evaluate((s) => [...document.querySelectorAll(s)].map((tr) => tr.textContent.match(/00123|cam-a7s3|LGT-001|NP-001|MON-7|\b10\b|\b009\b|\b9\b/)?.[0]).join(","), rowSel)); };
    await step("B_search", async () => ({ sku_zeros_00123: await q("00123"), sku_partial_123: await q("123"), upper_CAM_A7S3: await q("CAM-A7S3"), serial_000456: await q("000456"), devanagari: await q("क्यामेरा"), notes_hand: await q("hand note"), category_drones: await q("drones"), nohit: await q("zzzz-none"), trailing_space: await q("LGT-001 "), regexchars: await q(".*(") }));
    await shot(page, "B-search-nohit"); await search.fill("");
    await step("B_categoryChips", async () => page.evaluate(() => [...document.querySelectorAll("[aria-label='Filter by category'] button, [aria-label='Filter by category'] [role=option], [aria-label='Filter by category'] option")].map((e) => e.textContent.trim())));
    await step("B_rowBadges", async () => page.evaluate((s) => [...document.querySelectorAll(s)].map((tr) => tr.innerText.replace(/\s+/g, " ").slice(0, 140)), rowSel));
    await step("B_sortSkuAsc", async () => { const sel = page.locator("select").filter({ hasText: "SKU A–Z" }).first(); if (await sel.count()) await sel.selectOption({ label: "SKU A–Z" }); else { await page.getByTestId("sort-sku").click(); } await page.waitForTimeout(400); return page.evaluate((s) => [...document.querySelectorAll(s)].map((tr) => tr.innerText.replace(/\s+/g, " ").slice(0, 50)), rowSel); });
    await shot(page, "B-sorted");
    // selection persistence
    await step("B_selection", async () => {
      const o = {};
      await page.locator("tr", { hasText: "LGT-001" }).getByRole("checkbox").first().check();
      await page.locator("tr", { hasText: "MON-7" }).getByRole("checkbox").first().check();
      o.afterSelect2 = await selStatus(page);
      await search.fill("LGT"); await page.waitForTimeout(500); o.whileSearchHidesOne = await selStatus(page);
      await search.fill(""); await page.waitForTimeout(500); o.afterClearSearch = await selStatus(page);
      await page.locator("tr", { hasText: "MON-7" }).getByRole("checkbox").first().check().catch(() => {});
      o.reselected = await selStatus(page);
      await L.nav(page, /Import/); await page.waitForTimeout(300); await L.nav(page, /Library/); await page.waitForTimeout(600);
      o.afterPageChange = await selStatus(page);
      await page.locator("tr", { hasText: "LGT-001" }).getByRole("checkbox").first().check();
      await page.reload(); await page.locator(rowSel).first().waitFor(); o.afterReload = await selStatus(page);
      return o;
    });
    // inline edit one item; check others untouched
    await step("B_editOneDoesNotAlterOthers", async () => {
      const before = await L.items(page);
      await page.getByRole("button", { name: "Edit Aputure 300d" }).first().click();
      await page.getByTestId("item-name-input").fill("Aputure 300d Mk II");
      await page.getByRole("dialog").getByRole("button", { name: "Save Item", exact: true }).click(); await page.waitForTimeout(900);
      const after = await L.items(page);
      const diff = after.map((a, i) => { const bf = before.find((x) => x.id === a.id); const ch = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(bf || {})])) if (JSON.stringify(a[k]) !== JSON.stringify(bf?.[k])) ch[k] = [bf?.[k], a[k]]; return { id: a.id, ch }; }).filter((d) => Object.keys(d.ch).length);
      return { toasts: await L.toasts(page), diff };
    });
    // edit printed item SKU by hand -> needsReprint?
    await step("B_delete", async () => {
      const o = {};
      await page.locator("tr", { hasText: "MON-7" }).getByRole("checkbox").first().check();
      await page.getByRole("region", { name: "Selection actions" }).getByRole("button", { name: "Delete", exact: true }).click().catch(async () => { await page.getByRole("button", { name: "More selection actions" }).click(); await page.getByRole("menuitem", { name: /Delete/ }).click(); });
      const dlg = page.getByRole("dialog"); o.dialog = (await dlg.innerText()).replace(/\s+/g, " "); await shot(page, "B-delete-dialog");
      await dlg.getByRole("button", { name: /^Delete 1 item/ }).click(); await page.waitForTimeout(700);
      o.toasts = await L.toasts(page); o.undoButton = await page.locator(".app-toast-region button", { hasText: /undo/i }).count();
      o.itemsLeft = (await L.items(page)).map((i) => i.sku); await shot(page, "B-after-delete");
      return o;
    });
    R.B_console = logs.slice(0, 8); await ctx.close();
  }
  // --- C. leading zeros: import -> library -> queue -> rendered label
  await step("C_leadingZerosToLabel", async () => {
    const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const o = {};
    o.preview = (await paste(page, "Item Name\tSKU\tCategory\tSerial Number\tCopies\nSony FX6 Zero\t00123\tCamera\t000456\t1\nCanon Zero\t007\tLens\t\t2\n")).rows.map((r) => r.cells.slice(1, 3));
    o.toasts = await confirm(page);
    o.items = (await L.items(page)).filter((i) => /Zero/.test(i.name)).map((i) => ({ sku: i.sku, serial: i.serial_number, t: typeof i.sku }));
    o.queue = ((await L.queue(page)) || []).map((q) => ({ sku: q.item?.sku, serial: q.item?.serial_number, qty: q.qty }));
    await L.nav(page, /Print Queue/); await page.waitForTimeout(1500);
    o.queueRows = await page.evaluate(() => [...document.querySelectorAll("[data-testid=print-queue-row]")].map((r) => r.innerText.replace(/\s+/g, " ").slice(0, 120)));
    o.svgTexts = await page.evaluate(() => [...new Set([...document.querySelectorAll("svg text, svg tspan")].map((t) => t.textContent.trim()).filter((t) => /0+\d|SN|S\/N/.test(t)))].slice(0, 20));
    await shot(page, "C-queue-leading-zeros"); await ctx.close(); return o;
  });
  // --- D. re-import integrity (UI): identical data, three QR modes
  for (const mode of ["dual-purpose", "keep-mapped", "sku-only"]) {
    await step("D_reimportIdentical_" + mode, async () => {
      const { ctx, page } = await L.open(b, { seed: mkSeed(base) }); await page.locator(rowSel).first().waitFor();
      const pv = await paste(page, "Item Name\tSKU\nSony FX3 Body\t00123\nSony A7S III\tcam-a7s3\nAputure 300d\tLGT-001\n", { mode });
      await shot(page, "D-reimport-preview-" + mode);
      const t = await confirm(page); const after = await L.items(page); await ctx.close();
      return { tiles: pv.tiles, notes: pv.rows.map((r) => r.cells.slice(-1)[0]), toasts: t, after: after.slice(0, 3).map((i) => ({ id: i.id, sku: i.sku, name: i.name, qr_url_before: base.find((x) => x.id === i.id)?.qr_url, qr_url_after: i.qr_url, qrToken: i.qrToken, isPrinted: i.isPrinted, notes: i.notes })) };
    });
  }
  // --- E. re-import that renames a printed + queued item, changes SKU case
  await step("E_reimportRenameQueuedPrinted", async () => {
    const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const o = {};
    await page.locator("tr", { hasText: "CAM-FX3-01" }).getByTestId("queue-item").first().click(); await page.waitForTimeout(800);
    o.queueBefore = ((await L.queue(page)) || []).map((q) => ({ sku: q.item?.sku, name: q.item?.name }));
    const pv = await paste(page, "Item Name\tSKU\tCategory\nRENAMED FX3 KIT\tcam-fx3-01\tLens\n");
    o.tiles = pv.tiles; o.rows = pv.rows.map((r) => r.cells); await shot(page, "E-rename-preview");
    o.toasts = await confirm(page);
    const it = (await L.items(page)).find((i) => i.id === "demo-1");
    o.itemAfter = { sku: it.sku, name: it.name, category: it.category, isPrinted: it.isPrinted, needsReprint: it.needsReprint, qr_url: it.qr_url, qrToken: it.qrToken };
    o.queueAfter = ((await L.queue(page)) || []).map((q) => ({ sku: q.item?.sku, name: q.item?.name, category: q.item?.category }));
    await L.nav(page, /Print Queue/); await page.waitForTimeout(1200);
    o.queueRows = await page.evaluate(() => [...document.querySelectorAll("[data-testid=print-queue-row]")].map((r) => r.innerText.replace(/\s+/g, " ").slice(0, 140)));
    await shot(page, "E-queue-after-rename"); await ctx.close(); return o;
  });
  // --- F. duplicate rows: ticking the unselected duplicate
  await step("F_tickDuplicateRow", async () => {
    const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const o = {};
    await paste(page, "Item Name\tSKU\tSerial Number\nSony FX6\tCAM-FX6\tSN-1001\nSony FX6\tCAM-FX6\tSN-1002\nSony FX6\tCAM-FX6\tSN-1003\n", { ack: true });
    o.confirmBefore = (await L.previewState(page)).confirm;
    const boxes = page.locator(".imp-table tbody input[type=checkbox]"); await boxes.nth(1).check(); await boxes.nth(2).check();
    const pv = await L.previewState(page); o.confirmAfterTickingAll = pv.confirm; o.rowsChecked = pv.rows.map((r) => r.checked); await shot(page, "F-dups-ticked");
    o.toasts = await confirm(page); o.items = (await L.items(page)).filter((i) => i.sku === "CAM-FX6").map((i) => ({ sku: i.sku, serial: i.serial_number, qty: i.quantity }));
    await ctx.close(); return o;
  });
  // --- G. duplicate ids in stored data: edit/delete one affects the other?
  await step("G_duplicateIds", async () => {
    const seedItems = [{ id: "same", sku: "TW-1", name: "Twin A", category: "Lens", quantity: "1" }, { id: "same", sku: "TW-2", name: "Twin B", category: "Lens", quantity: "1" }, { id: "x3", sku: "TW-3", name: "Other C", category: "Lens", quantity: "1" }];
    const { ctx, page, logs } = await L.open(b, { seed: mkSeed(seedItems) }); await page.locator(rowSel).first().waitFor(); const o = {};
    await page.locator("tr", { hasText: "TW-1" }).getByRole("checkbox").first().check(); o.status = await selStatus(page);
    o.checkedRows = await page.evaluate((s) => [...document.querySelectorAll(s)].filter((tr) => tr.querySelector("input[type=checkbox]")?.checked).length, rowSel);
    await ctx.close(); o.console = logs.slice(0, 3); return o;
  });
  // --- H. import bypasses manual-edit guards (long SKU, qty>500)
  await step("H_importVsManualGuards", async () => {
    const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); const o = {};
    const longSku = "LONG-" + "9".repeat(120);
    await paste(page, `Item Name\tSKU\tQuantity\nLong sku lens\t${longSku}\t99999\nNeg qty lens\tNEG-1\t-5\nText qty lens\tTXT-1\tabc\n`);
    o.toasts = await confirm(page);
    o.items = (await L.items(page)).filter((i) => /lens$/.test(i.name)).map((i) => ({ skuLen: i.sku.length, qty: i.quantity }));
    await L.nav(page, /Library/); await page.waitForTimeout(800);
    o.rows = await page.evaluate((s) => [...document.querySelectorAll(s)].slice(3).map((tr) => ({ text: tr.innerText.replace(/\s+/g, " ").slice(0, 60), units: tr.querySelector("input[aria-label^='Units owned']")?.value })), rowSel);
    await shot(page, "H-import-bypass");
    // try queueing the negative-quantity item
    await page.locator("tr", { hasText: "NEG-1" }).getByTestId("queue-item").first().click().catch(() => {}); await page.waitForTimeout(700);
    o.queueNegToasts = await L.toasts(page); o.alerts = await page.evaluate(() => [...document.querySelectorAll("[role=alert]")].map((a) => a.textContent.slice(0, 200)));
    await ctx.close(); return o;
  });
  // --- I. CSV export download: bytes, BOM, formula neutralisation
  await step("I_exportCsv", async () => {
    const seedItems = [{ id: "e1", sku: "00123", name: "=HYPERLINK(\"http://evil.example\",\"x\")", category: "Camera", quantity: "3", notes: "@SUM(A1)", serial_number: "000456" }, { id: "e2", sku: "+1DIOP", name: "+1 Diopter", category: "Lens", quantity: "1" }, { id: "e3", sku: "NP-1", name: "क्यामेरा Café 🎥", category: "Camera", quantity: "1" }];
    const { ctx, page } = await L.open(b, { seed: mkSeed(seedItems) }); await page.locator(rowSel).first().waitFor(); const o = {};
    o.exportButtons = await page.evaluate(() => [...document.querySelectorAll("button")].map((x) => x.textContent.trim()).filter((t) => /export|csv|excel/i.test(t)));
    const tryDl = async (re) => { const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.getByRole("button", { name: re }).first().click().then(async () => { const mi = page.getByRole("menuitem", { name: /CSV/i }); if (await mi.count()) await mi.first().click(); })]); const p = L.path.join(L.DIR, "export-ui-download.csv"); await dl.saveAs(p); return p; };
    try { const p = await tryDl(/Export/i); const buf = fs.readFileSync(p); o.firstBytesHex = buf.slice(0, 3).toString("hex"); o.hasUtf8Bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf; o.text = buf.toString("utf8"); o.toasts = await L.toasts(page); } catch (e) { o.exception = String(e).slice(0, 300); await shot(page, "I-export-fail"); }
    await ctx.close(); return o;
  });
  fs.writeFileSync(L.path.join(L.DIR, "ui-library-results.json"), JSON.stringify(R, null, 2)); await b.close();
})();
