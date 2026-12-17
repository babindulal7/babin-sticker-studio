// Misc: category guess through UI, bulk "Design selected", barcode collision from xlsx, filter chips.
const L = require("./lib.cjs"); const fs = require("fs"); const R = {};
const XLSX = require("C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt/node_modules/xlsx");
(async () => {
  const ws = XLSX.utils.aoa_to_sheet([["Item Name", "SKU", "Serial Number"], ["Synthetic Tripod A", 4006381333931, 400638133393101], ["Synthetic Tripod B", 4006381444042, 400638144404202], ["Synthetic Light C", 4006389999999, 77]]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Inv"); XLSX.writeFile(wb, L.path.join(L.DIR, "inputs", "34-numeric-barcodes.xlsx"));
  const b = await L.launch();
  { const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); await L.nav(page, /Import/);
    await page.getByTestId("inventory-file-input").setInputFiles(L.path.join(L.DIR, "inputs", "34-numeric-barcodes.xlsx")); await page.getByRole("heading", { name: "Map columns" }).waitFor();
    await page.getByRole("button", { name: /Analyze & Preview/ }).click(); await page.getByRole("heading", { name: "Import validation and diff preview" }).waitFor();
    const pv = await L.previewState(page); await page.screenshot({ path: L.path.join(L.DIR, "shots", "misc-numeric-barcodes-preview.png") });
    await page.getByRole("checkbox", { name: /I acknowledge duplicate SKUs/ }).check().catch(() => {}); await page.getByRole("button", { name: /Confirm Safe Merge/ }).click(); await page.waitForTimeout(900);
    R.numericBarcodes = { tiles: pv.tiles, alerts: pv.alerts.map((a) => a.slice(0, 90)), rows: pv.rows.map((r) => [r.checked, ...r.cells.slice(0, 3), r.cells.slice(-1)[0]]), toasts: await L.toasts(page), items: (await L.items(page)).filter((i) => /Synthetic/.test(i.name)).map((i) => ({ sku: i.sku, name: i.name, serial: i.serial_number })) };
    await ctx.close(); }
  { const { ctx, page } = await L.open(b); await page.getByText("CAM-FX3-01").first().waitFor(); await L.nav(page, /Import/);
    await page.getByLabel("Or paste rows from a spreadsheet").fill("Item Name\tSKU\nC-Stand 40in\tGRP-1\nSandbag 15lb\tGRP-2\nSmallHD 702 Monitor\tMON-1\nSecond Hand Tripod\tGRP-3\nZorblax Widget\tZZ-1\n");
    await page.getByRole("button", { name: "Use pasted rows", exact: true }).click(); await page.getByRole("button", { name: /Analyze & Preview/ }).click(); await page.getByRole("heading", { name: "Import validation and diff preview" }).waitFor();
    const pv = await L.previewState(page); await page.screenshot({ path: L.path.join(L.DIR, "shots", "misc-category-guess-preview.png") });
    R.categoryGuessUi = pv.rows.map((r) => r.cells.slice(1, 4)); await page.getByRole("button", { name: /Confirm Safe Merge/ }).click(); await page.waitForTimeout(900);
    // bulk design
    await L.nav(page, /Library/); await page.locator("[data-testid=library-content] tbody tr").first().waitFor();
    await page.locator("tr", { hasText: "GRP-1" }).getByRole("checkbox").first().check(); await page.locator("tr", { hasText: "MON-1" }).getByRole("checkbox").first().check();
    const bar = page.getByRole("region", { name: "Selection actions" }); R.bulkBarButtons = await bar.getByRole("button").allInnerTexts();
    await bar.getByRole("button", { name: /Design 2 selected/ }).click(); await page.waitForTimeout(1500);
    R.afterBulkDesign = { title: await page.locator("#page-title").innerText().catch(() => null), hasBoth: [await page.getByText("GRP-1").count(), await page.getByText("MON-1").count()], toasts: await L.toasts(page) };
    await page.screenshot({ path: L.path.join(L.DIR, "shots", "misc-bulk-design.png") }); await ctx.close(); }
  fs.writeFileSync(L.path.join(L.DIR, "ui-misc-results.json"), JSON.stringify(R, null, 2)); console.log(JSON.stringify(R, null, 1)); await b.close();
})();
