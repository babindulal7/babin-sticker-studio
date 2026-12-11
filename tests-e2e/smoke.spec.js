// Browser smoke test of the main workflow: import -> design -> queue -> print preview.
// Each test starts with empty browser storage, so the app shows its three sample items.
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { PDF_MM_TOLERANCE, pdfPageBoxes, sha256Hex } from "../src/utils/jobBundle.js";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

async function openApp(page) {
  await page.goto("/");
  // The Library is the start page and lists the sample items.
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
}

test("app loads and shows the Library", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await openApp(page);
  await expect(nav(page, /Library/)).toBeVisible();
  await expect(nav(page, /Designer/)).toBeVisible();
  await expect(nav(page, /Print Queue/)).toBeVisible();
  await expect(nav(page, /Import/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("import an Excel workbook with the locally bundled spreadsheet parser", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet([{ "Item Name": "E2E Excel Light", SKU: "E2E-XLS-01", Category: "Lighting" }]);
  XLSX.utils.book_append_sheet(workbook, sheet, "Equipment");
  await page.getByTestId("inventory-file-input").setInputFiles({
    name: "e2e-import.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: XLSX.write(workbook, { bookType: "xlsx", type: "buffer" }),
  });
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();
  await expect(page.getByText("E2E-XLS-01").first()).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Excel", exact: true }).click();
  const download = await downloadPromise;
  const exported = XLSX.read(await readFile(await download.path()), { type: "buffer" });
  const rows = XLSX.utils.sheet_to_json(exported.Sheets[exported.SheetNames[0]]);
  expect(rows.some((row) => row.SKU === "E2E-XLS-01")).toBe(true);
});

test("import a CSV, design the item, queue it and see it on the Print page", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();

  const csv = "Item Name,SKU,Category\nE2E Import Light,E2E-IMP-01,Lighting\n";
  await page.getByTestId("inventory-file-input").setInputFiles({
    name: "e2e-import.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  });

  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();

  // Back on the Library with the new item.
  const row = page.locator("tr", { hasText: "E2E-IMP-01" });
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: /Design/ }).click();
  const addToQueue = page.getByRole("button", { name: /Add 1 to Print Queue/ });
  await expect(addToQueue).toBeVisible();
  await addToQueue.click();

  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
});

test("add an item by hand, queue it, and the queue survives a reload", async ({ page }) => {
  await openApp(page);

  await page.getByTestId("add-item").click();
  await page.getByTestId("item-name-input").fill("E2E Hand Added Stand");
  await page.getByTestId("item-sku-input").fill("E2E-HAND-01");
  await page.getByRole("button", { name: "Save Item" }).click();

  const row = page.locator("tr", { hasText: "E2E-HAND-01" });
  await expect(row).toBeVisible();
  await row.getByTestId("queue-item").click();

  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();

  // Saved data comes back after a reload (browser storage).
  await page.reload();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
  await nav(page, /Library/).click();
  await expect(page.locator("tr", { hasText: "E2E-HAND-01" })).toBeVisible();
});

test("import a physical-unit JSON file, preview, confirm and retry without duplicates", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  const unit = {
    unit_id: "e2e-unit-1",
    product_id: "e2e-product",
    asset_code: "E2E-PRODUCT",
    asset_tag: "E2E-PRODUCT-09",
    name: "Synthetic camera",
    category: "Camera",
    status: "In Stock",
  };
  const upload = {
    name: "e2e-units.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schema: "babin.unit-labels.v1", units: [unit] })),
  };
  const input = page.getByLabel("Choose JSON file");
  await input.setInputFiles(upload);
  await expect(page.getByText("1 unit labels · 0 retired skipped")).toBeVisible();
  await expect(page.getByText("E2E-PRODUCT-09 — Synthetic camera")).toBeVisible();
  await page.getByRole("button", { name: "Add to print queue" }).click();
  await expect(page.getByText(/1 added; 0 already queued/)).toBeVisible();
  await input.setInputFiles(upload);
  await page.getByRole("button", { name: "Add to print queue" }).click();
  await expect(page.getByText(/0 added; 1 already queued/)).toBeVisible();
  await page.getByRole("button", { name: "Open print queue" }).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
  await expect(page.getByTestId("queue-asset-sku")).toHaveText("E2E-PRODUCT-09");
  await expect(page.getByRole("button", { name: "OS asset: use job history for a deliberate reprint" })).toBeDisabled();
});

test("preview a label catalog without modifying the library or print queue", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  await page.getByText("Equipment & location label preview", { exact: true }).click();
  const data = {
    schema: "babin.label-catalog.v1",
    rows: [
      { id: "WH01", type: "warehouse", name: "Synthetic warehouse" },
      { id: "R01", type: "rack", name: "Synthetic rack", parent_id: "WH01" },
      {
        id: "E01",
        type: "equipment",
        name: "Synthetic camera",
        asset_tag: "E2E-ASSET-09",
        parent_id: "R01",
      },
    ],
  };
  await page.getByTestId("label-catalog-input").setInputFiles({
    name: "catalog.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(page.getByText("3 catalog labels · preview only")).toBeVisible();
  await expect(page.getByTestId("catalog-label-layout")).toContainText("LOC:WAREHOUSE:WH01");
  await page.getByLabel("Label type").selectOption("equipment");
  await expect(page.getByTestId("catalog-label-layout")).toContainText("E2E-ASSET-09");
  await expect(page.getByText("Parent: Synthetic rack")).toBeVisible();
  await expect(page.getByText("Existing asset tag — unchanged")).toBeVisible();
  await page.getByRole("button", { name: "Clear preview" }).click();
  await expect(page.getByTestId("catalog-label-layout")).toHaveCount(0);
  await nav(page, /Library/).click();
  await expect(page.locator("tr", { hasText: "E2E-ASSET-09" })).toHaveCount(0);
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});

test("all three import entry points coexist and catalog preview leaves OS queue unchanged", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  const unit = {
    unit_id: "combined-u1",
    product_id: "combined-p1",
    asset_code: "COMBINED-P1",
    asset_tag: "COMBINED-P1-09",
    name: "Synthetic unit",
    category: "Camera",
    status: "In Stock",
  };
  const input = page.getByLabel("Choose JSON file");
  await expect(page.getByTestId("inventory-file-input")).toHaveCount(1);
  await input.setInputFiles({
    name: "units.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schema: "babin.unit-labels.v1", units: [unit] })),
  });
  await page.getByRole("button", { name: "Add to print queue" }).click();
  await expect(page.getByText(/1 added; 0 already queued/)).toBeVisible();
  await page.getByText("Equipment & location label preview", { exact: true }).click();
  const catalog = {
    schema: "babin.label-catalog.v1",
    rows: [
      { id: "WH-TEST", type: "warehouse", name: "Test warehouse" },
      {
        id: "COMBINED-U1",
        type: "equipment",
        name: "Synthetic unit",
        asset_tag: unit.asset_tag,
        parent_id: "WH-TEST",
      },
    ],
  };
  await page.getByTestId("label-catalog-input").setInputFiles({
    name: "catalog.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(catalog)),
  });
  await expect(page.getByText("2 catalog labels · preview only")).toBeVisible();
  await page.getByLabel("Label type").selectOption("equipment");
  await expect(page.getByTestId("catalog-label-layout")).toContainText(unit.asset_tag);
  await page.getByRole("button", { name: "Clear preview" }).click();
  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
  await expect(page.getByTestId("queue-asset-sku")).toHaveText(unit.asset_tag);
  await expect(page.getByText("LOC:WAREHOUSE:WH-TEST", { exact: true })).toHaveCount(0);
});

test("production workspace exposes history, dimension and placement checks without printing", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await expect(page.getByRole("heading", { name: "Production workspace" })).toBeVisible();
  await expect(page.getByText("0 jobs · 0 unique label keys in recorded history")).toBeVisible();
  await page.getByRole("button", { name: "Dimensions", exact: true }).click();
  await expect(page.getByText(/Safe area:/)).toBeVisible();
  await page.getByLabel("Width (mm)", { exact: true }).fill("0");
  await expect(page.getByLabel("Width (mm)", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Placement", exact: true }).click();
  await page.getByLabel("Clear width (mm)").fill("55");
  await page.getByLabel("Clear height (mm)").fill("26");
  await expect(page.getByText("Suggested size: 51 × 25 mm")).toBeVisible();
  await page.getByLabel("vent", { exact: true }).check();
  await expect(page.getByText("Do not cover a protected area.")).toBeVisible();
  await page.getByRole("button", { name: "Layout draft", exact: true }).click();
  await expect(page.getByTestId("draft-layout")).toBeVisible();
  await page.getByRole("button", { name: "Layout logo", exact: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Redo", exact: true })).toBeEnabled();
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});

test("save and reopen an equipment placement guide with a photo", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await page.getByRole("button", { name: "Placement", exact: true }).click();
  await page
    .getByLabel("Equipment", { exact: true })
    .selectOption({ label: "Sony FX3 Cinema Line Camera Kit — CAM-FX3-01" });
  await expect(page.getByLabel("Placement instructions")).toBeVisible();
  await page.getByLabel("Clear width (mm)").fill("55");
  await page.getByLabel("Clear height (mm)").fill("26");
  await page.getByLabel("Placement instructions").fill("Synthetic clear panel.");
  const photo = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 40;
    c.height = 30;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ccc";
    ctx.fillRect(0, 0, 40, 30);
    return c.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Equipment photo").setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from(photo, "base64"),
  });
  await expect(page.getByAltText("Equipment placement reference")).toBeVisible();
  await page.getByLabel("Marker X (%)").fill("25");
  await page.getByLabel("Marker Y (%)").fill("60");
  await page.getByRole("button", { name: "Mark sticker position on photo" }).press("Enter");
  await expect(page.getByLabel("Marker X (%)")).toHaveValue("25");
  await expect(page.getByLabel("Marker Y (%)")).toHaveValue("60");
  await page.getByRole("button", { name: "Save placement guide" }).click();
  await expect(page.getByText("Placement guide saved locally.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Placement", exact: true }).click();
  await page
    .getByLabel("Equipment", { exact: true })
    .selectOption({ label: "Sony FX3 Cinema Line Camera Kit — CAM-FX3-01" });
  await expect(page.getByLabel("Placement instructions")).toHaveValue("Synthetic clear panel.");
  await expect(page.getByAltText("Equipment placement reference")).toBeVisible();
  await expect(page.getByLabel("Marker X (%)")).toHaveValue("25");
  await expect(page.getByLabel("Marker Y (%)")).toHaveValue("60");
  await page.getByLabel("vent", { exact: true }).check();
  await expect(page.getByRole("button", { name: "Save placement guide" })).toBeDisabled();
});

test("custom dimensions use shared geometry without adding production labels", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await page.getByRole("button", { name: "Dimensions", exact: true }).click();
  await page.getByLabel("Width (mm)", { exact: true }).fill("55.5");
  await page.getByLabel("Height (mm)", { exact: true }).fill("26");
  await expect(page.getByTestId("custom-geometry-status")).toContainText("Geometry checks passed");
  await page.getByLabel("Reserve vinyl cutter marks").check();
  await expect(page.getByTestId("custom-geometry-status")).toContainText("2/2 labels placed");
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});

test("reusable layout drafts persist and can be cloned without entering print queue", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await page.getByRole("button", { name: "Layout draft", exact: true }).click();
  await page.getByLabel("Design name", { exact: true }).fill("E2E camera draft");
  await page.getByRole("button", { name: "Save as new / clone", exact: true }).click();
  await expect(page.getByText("Draft version saved locally.")).toBeVisible();
  await page.getByRole("button", { name: "Layout logo", exact: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await page.getByRole("button", { name: "Save new version", exact: true }).click();
  await expect(page.getByLabel("Saved version", { exact: true })).toHaveValue("2");
  await page.getByLabel("Saved version", { exact: true }).selectOption("1");
  await page.getByRole("button", { name: "Load selected version", exact: true }).click();
  await expect(page.getByLabel("Selected X (mm)", { exact: true })).toHaveValue("4");
  await page.getByLabel("Design name", { exact: true }).fill("E2E clone");
  await page.getByRole("button", { name: "Save as new / clone", exact: true }).click();
  await expect(page.getByLabel("Saved design", { exact: true }).locator("option")).toHaveCount(3);
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
  await nav(page, /Production/).click();
  await page.getByRole("button", { name: "Layout draft", exact: true }).click();
  await expect(page.getByLabel("Saved design", { exact: true }).locator("option")).toHaveCount(3);
  await page.getByLabel("Saved design", { exact: true }).selectOption({ label: "E2E camera draft" });
  await expect(page.getByLabel("Saved version", { exact: true })).toHaveValue("2");
});

test("choose several sizes of the same asset and queue distinct physical stickers", async ({ page }) => {
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByLabel("Select multiple sticker sizes", { exact: true }).check();
  await page.getByRole("button", { name: /Lens \/ monitor/ }).click();
  await expect(page.getByText(/2 sizes selected · 2 stickers/)).toBeVisible();
  await page.getByRole("button", { name: "Add 2 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 2 Stickers/ })).toBeVisible();
});

test("mixed sizes actually dispatch printable artwork, cancel safely and keep Print reachable", async ({ page }) => {
  await page.addInitScript(() => {
    window.__printCalls = [];
    window.desktopPrint = {
      isElectron: true,
      printHtml: async (payload) => {
        window.__printCalls.push(payload);
        return window.__printCalls.length === 1 ? { ok: false, cancelled: true } : { ok: true };
      },
    };
  });
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByLabel("Select multiple sticker sizes", { exact: true }).check();
  await page.getByRole("button", { name: /Lens \/ monitor/ }).click();
  await page.getByRole("button", { name: "Add 2 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  const button = page.getByTestId("primary-print-button");
  await expect(button).toBeEnabled();
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 600 },
    { width: 768, height: 1024 },
    { width: 390, height: 650 },
  ]) {
    await page.setViewportSize(size);
    await expect(button).toBeInViewport();
  }
  await button.click();
  await expect.poll(() => page.evaluate(() => window.__printCalls.length)).toBe(1);
  await expect(button).toBeEnabled();
  await expect(page.getByText("Print cancelled. Nothing was counted.")).toBeVisible();
  await button.click();
  await expect.poll(() => page.evaluate(() => window.__printCalls.length)).toBe(2);
  await expect(page.getByText(/2 labels sent to the printer/)).toBeVisible();
  await expect(button).toBeDisabled();
  await expect(page.getByTestId("print-block-reason")).toContainText(/waiting|already/i);
  const payload = await page.evaluate(() => window.__printCalls[1]);
  expect(payload.html).toContain("CAM-FX3-01");
  expect(payload.html).toContain("t3");
  expect(payload.html).toContain("t2x");
  await expect(button).toBeInViewport();
});
test("legacy mixed size queue warns and can be explicitly repaired without dropping labels", async ({ page }) => {
  await page.addInitScript(() => {
    const item = {
      id: "demo-1",
      sku: "CAM-FX3-01",
      name: "Sony FX3 Cinema Line Camera Kit",
      category: "Camera",
    };
    localStorage.setItem(
      "babin_sticker_queue",
      JSON.stringify([
        { item, templateId: "t3", qty: 1 },
        { item, templateId: "t2x", qty: 1 },
      ])
    );
  });
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 2 Stickers");
  await expect(page.getByTestId("repeat-copies-warning")).toBeVisible();
  await page.getByTestId("repair-mixed-sizes").click();
  await expect(page.getByTestId("repeat-copies-warning")).toHaveCount(0);
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 2 Stickers");
});

test("ordinary legacy mixed sizes dispatch, confirm and remain printable with a warning", async ({ page }) => {
  await page.addInitScript(() => {
    const item = {
      id: "demo-1",
      sku: "CAM-FX3-01",
      name: "Sony FX3 Cinema Line Camera Kit",
      category: "Camera",
    };
    localStorage.setItem(
      "babin_sticker_queue",
      JSON.stringify([
        { item, templateId: "t3", qty: 1 },
        { item, templateId: "t2x", qty: 1 },
      ])
    );
    window.__printCalls = 0;
    window.desktopPrint = {
      isElectron: true,
      printHtml: async () => {
        window.__printCalls++;
        return { ok: true };
      },
    };
  });
  await openApp(page);
  await nav(page, /Print Queue/).click();
  const print = page.getByTestId("primary-print-button");
  await expect(page.getByTestId("repeat-copies-warning")).toBeVisible();
  await expect(print).toBeEnabled();
  await print.click();
  await expect(page.getByRole("button", { name: "Confirm printed (2)", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Confirm printed (2)", exact: true }).click();
  await expect(page.getByTestId("already-printed-warning")).toContainText("2 selected sticker(s) were already printed");
  await expect(print).toBeEnabled();
  await print.click();
  await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(2);
});

test("already printed local labels show a warning and remain printable", async ({ page }) => {
  await page.addInitScript(() => {
    window.__printCalls = 0;
    window.desktopPrint = {
      isElectron: true,
      printHtml: async () => {
        window.__printCalls++;
        return { ok: true };
      },
    };
  });
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByLabel("Select multiple sticker sizes", { exact: true }).check();
  await page.getByRole("button", { name: /Lens \/ monitor/ }).click();
  await page.getByRole("button", { name: "Add 2 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  const print = page.getByTestId("primary-print-button");
  await expect(print).toBeEnabled();
  await print.click();
  await expect(page.getByRole("button", { name: "Confirm printed (2)", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Confirm printed (2)", exact: true }).click();
  await expect(page.getByTestId("already-printed-warning")).toContainText("2 selected sticker(s) were already printed");
  await expect(print).toBeEnabled();
  await print.click();
  await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(2);
});

test("light grey workspace keeps controls on left and preview available at all sizes", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openApp(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  const controls = page.getByTestId("designer-controls"),
    preview = page.getByTestId("designer-preview");
  await expect(controls.getByRole("button", { name: "Zoom in", exact: true })).toBeVisible();
  await expect(preview.getByRole("button")).toHaveCount(0);
  await page.getByLabel("Select multiple sticker sizes", { exact: true }).check();
  await page.getByRole("button", { name: /Lens \/ monitor/ }).click();
  await expect(preview.getByText(/51 × 25 mm/)).toBeVisible();
  await expect(preview.getByText(/70 × 30 mm/)).toBeVisible();
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 600 },
    { width: 768, height: 1024 },
    { width: 390, height: 650 },
  ]) {
    await page.setViewportSize(size);
    await expect(preview).toBeInViewport();
    await expect(page.getByRole("button", { name: "Add 2 to Print Queue", exact: true })).toBeInViewport();
    if (size.width > 640) {
      const a = await controls.boundingBox(),
        b = await preview.boundingBox();
      expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
    }
  }
  await page.getByRole("button", { name: "Add 2 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  const pc = page.getByTestId("print-controls"),
    pp = page.getByTestId("print-preview");
  await expect(pc.getByRole("button", { name: "Next page", exact: true })).toBeVisible();
  await expect(pp.getByRole("button")).toHaveCount(0);
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 600 },
    { width: 768, height: 1024 },
    { width: 390, height: 650 },
  ]) {
    await page.setViewportSize(size);
    await expect(pp).toBeInViewport();
    await expect(page.getByTestId("primary-print-button")).toBeInViewport();
    if (size.width > 640) {
      const a = await pc.boundingBox(),
        b = await pp.boundingBox();
      expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
    }
  }
});

test("production tool navigation and desktop layout editor inspector are on the left", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  const tools = page.getByTestId("production-controls"),
    content = page.locator(".studio-production-content");
  let a = await tools.boundingBox(),
    b = await content.boundingBox();
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
  await tools.getByRole("button", { name: "Layout draft", exact: true }).click();
  a = await page.getByTestId("layout-draft-controls").boundingBox();
  b = await page.getByTestId("draft-layout").boundingBox();
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
});

test("Library can save item sizes and queue several equipment items in several sizes", async ({ page }) => {
  await openApp(page);
  const rows = page.locator("tbody tr");
  await rows.first().getByRole("button", { name: "Sizes", exact: true }).click();
  const panel = page.getByTestId("library-batch-controls");
  await panel.getByLabel("Select size Equipment Tag", { exact: true }).check();
  await panel.getByRole("button", { name: "Save preferred sizes", exact: true }).click();
  await panel.getByRole("button", { name: "Close size controls", exact: true }).click();
  await rows.first().getByRole("button", { name: "Sizes", exact: true }).click();
  await expect(panel.getByLabel("Select size Equipment Tag", { exact: true })).toBeChecked();
  await panel.getByRole("button", { name: "Close size controls", exact: true }).click();
  await rows.nth(0).getByRole("checkbox").check();
  await rows.nth(1).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Choose sizes for selected", exact: true }).click();
  await panel.getByLabel("Select size Equipment Tag", { exact: true }).check();
  await panel.getByLabel("Select size Studio Flagship", { exact: true }).check();
  await panel.getByLabel("Copies of Studio Flagship", { exact: true }).fill("2");
  await expect(panel.getByRole("button", { name: "Queue 6 selected stickers", exact: true })).toBeEnabled();
  await panel.getByRole("button", { name: "Queue & open print", exact: true }).click();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 6 Stickers");
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
  const rowsInQueue = page.getByTestId("print-queue-row");
  await page.getByLabel("Sort queue").selectOption("qty:desc");
  await expect(rowsInQueue).toHaveCount(4);
  await rowsInQueue.first().getByTitle("Remove from queue").click();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 4 Stickers");
});

test("fit preview controls stay left and do not alter physical print count", async ({ page }) => {
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByTestId("designer-controls").getByRole("button", { name: "Fit preview", exact: true }).click();
  await page.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  await page.getByTestId("print-controls").getByRole("button", { name: "Fit page", exact: true }).click();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 1 Stickers");
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("Library remembers bulk defaults, supports custom categories and safe quick editing", async ({ page }) => {
  await openApp(page);
  const row = page.locator("tr", { hasText: "CAM-FX3-01" });
  await row.getByLabel("Category of CAM-FX3-01", { exact: true }).fill("Cinema Accessories");
  await row.getByLabel("Category of CAM-FX3-01", { exact: true }).press("Enter");
  await row.getByLabel("Units owned of CAM-FX3-01", { exact: true }).fill("3");
  await row.getByLabel("Units owned of CAM-FX3-01", { exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Cinema Accessories", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cinema Accessories", exact: true }).click();
  await expect(row).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "All", exact: true }).click();
  const rows = page.locator("tbody tr");
  await rows.nth(0).getByRole("checkbox").check();
  await rows.nth(1).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Choose sizes for selected", exact: true }).click();
  const panel = page.getByTestId("library-batch-controls");
  await panel.getByLabel("Select size Studio Flagship", { exact: true }).check();
  await panel.getByLabel("Select size Equipment Tag", { exact: true }).check();
  await panel.getByLabel("Quantity mode").selectOption("inventory-copies");
  await panel.getByRole("button", { name: "Remember as bulk defaults", exact: true }).click();
  await expect(page.getByText("Bulk size and quantity defaults saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Cinema Accessories", exact: true })).toBeVisible();
  await rows.nth(0).getByRole("checkbox").check();
  await rows.nth(1).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Choose sizes for selected", exact: true }).click();
  await expect(panel.getByLabel("Quantity mode")).toHaveValue("inventory-copies");
  await expect(panel.getByLabel("Select size Studio Flagship", { exact: true })).toBeChecked();
  await expect(panel.getByLabel("Select size Equipment Tag", { exact: true })).toBeChecked();
});

test("Library rows edit in place and queue every chosen size in one click", async ({ page }) => {
  await openApp(page);
  const row = page.locator("tr", { hasText: "LNS-SIG-2470" });
  const name = row.getByLabel("Name of LNS-SIG-2470", { exact: true });
  await name.fill("Sigma 24-70 Art");
  await name.press("Enter");
  await expect(name).toHaveValue("Sigma 24-70 Art");
  await name.fill("thrown away");
  await name.press("Escape");
  await expect(name).toHaveValue("Sigma 24-70 Art");
  const chip = row.getByRole("button", { name: "Studio Flagship for LNS-SIG-2470", exact: true });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await row.getByTestId("queue-item").click();
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("print-queue-row")).toHaveCount(2);
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 2 Stickers");
});

test("print queue thumbnails, editable quantities and selective row/label jobs", async ({ page }) => {
  await openApp(page);
  const rows = page.locator("tbody tr");
  await rows.nth(0).getByTestId("queue-item").click();
  await rows.nth(1).getByTestId("queue-item").click();
  await nav(page, /Print Queue/).click();
  const queueRows = page.getByTestId("print-queue-row");
  await expect(queueRows).toHaveCount(2);
  await expect(queueRows.first().getByTestId("queue-thumbnail")).toBeVisible();
  const q = queueRows.first().getByRole("spinbutton");
  await q.fill("2");
  await q.press("Enter");
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 3 Stickers");
  await queueRows.first().getByRole("checkbox").check();
  await page.getByRole("button", { name: "Prepare selected rows (1)", exact: true }).click();
  await expect(page.getByTestId("selection-job")).toBeVisible();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 2 Stickers");
  await page.getByRole("button", { name: "Back to full queue", exact: true }).click();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 3 Stickers");
  await page.getByText("Choose individual labels on this page", { exact: true }).click();
  await page.getByRole("region", { name: "Selective printing" }).getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Prepare selected labels (1)", exact: true }).click();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 1 Stickers");
  await page.getByRole("button", { name: "Back to full queue", exact: true }).click();
  await expect(queueRows).toHaveCount(2);
});

test("legacy migration previews and adds only reviewed new equipment without replacing current inventory", async ({
  page,
}) => {
  await openApp(page);
  await nav(page, /Import/).click();
  const panel = page.getByTestId("legacy-migration");
  await panel.getByText("Legacy app migration", { exact: true }).click();
  const item = {
    id: "legacy-e2e",
    sku: "LEGACY-NEW-01",
    name: "Legacy test camera",
    category: "Camera",
    quantity: 1,
    isPrinted: true,
  };
  await panel.getByLabel("Legacy JSON file").setInputFiles({
    name: "legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ br_items: [item], br_queue: [{ itemId: item.id, item, templateId: "t3", qty: 1 }] })
    ),
  });
  await expect(panel.getByTestId("legacy-summary")).toContainText("1 new items");
  await expect(panel.getByRole("button", { name: "Import reviewed legacy records" })).toBeDisabled();
  await panel.getByRole("checkbox", { name: /I reviewed/ }).check();
  await panel.getByRole("button", { name: "Import reviewed legacy records" }).click();
  await nav(page, /Library/).click();
  await expect(page.getByText("LEGACY-NEW-01", { exact: true })).toBeVisible();
  await expect(page.getByText("CAM-FX3-01", { exact: true })).toBeVisible();
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});

test("preview zoom, auto-fit, keyboard and drag stay visual-only", async ({ page }) => {
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  const d = page.getByTestId("designer-preview-canvas"),
    dz = page.getByTestId("designer-zoom"),
    dc = page.getByTestId("designer-controls");
  await expect(dc.getByLabel("Auto-fit preview")).toBeChecked();
  await d.focus();
  await d.press("0");
  await expect(dz).toHaveText("100%");
  await expect(dc.getByLabel("Auto-fit preview")).not.toBeChecked();
  await d.press("+");
  await expect(dz).toHaveText("120%");
  await d.press("f");
  await expect(dc.getByLabel("Auto-fit preview")).toBeChecked();
  await page.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  const preview = page.getByTestId("print-preview-canvas"),
    controls = page.getByTestId("print-controls"),
    zoom = page.getByTestId("print-zoom");
  await expect(controls.getByLabel("Auto-fit preview")).toBeChecked();
  await preview.focus();
  await preview.press("0");
  await expect(zoom).toHaveText("70%");
  for (let i = 0; i < 9; i++) await preview.press("+");
  await expect(zoom).toHaveText("200%");
  const rect = await preview.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await expect(preview).toHaveAttribute("data-panning", "true");
  await page.mouse.move(rect.x + rect.width / 2 - 60, rect.y + rect.height / 2 - 70, { steps: 5 });
  await page.mouse.up();
  await expect(preview).toHaveAttribute("data-panning", "false");
  expect(await preview.evaluate((el) => el.scrollTop + el.scrollLeft)).toBeGreaterThan(0);
  await preview.press("f");
  await expect(controls.getByLabel("Auto-fit preview")).toBeChecked();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 1 Stickers");
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("smart 7-step is opt-in and requires review of exact quantities before queuing", async ({ page }) => {
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  const c = page.getByTestId("designer-controls"),
    smart = c.getByLabel("Smart 7-step size distribution"),
    qty = c.getByLabel("Sticker quantity");
  await expect(smart).not.toBeChecked();
  await c.getByRole("button", { name: /Case \/ big kit/ }).click();
  await qty.fill("21");
  await expect(c.getByRole("button", { name: "Add 21 to Print Queue", exact: true })).toBeEnabled();
  await smart.check();
  const breakdown = c.getByTestId("smart-size-breakdown"),
    review = breakdown.getByLabel("I reviewed the exact sizes and quantities");
  await expect(breakdown.getByText("Flight Case / Gear · 100 × 45 mm", { exact: true })).toBeVisible();
  await expect(breakdown.getByText("Standard Roll · 62 × 29 mm", { exact: true })).toBeVisible();
  await expect(breakdown.getByText("7 copies", { exact: true })).toHaveCount(3);
  await expect(c.getByRole("button", { name: "Add 21 to Print Queue", exact: true })).toBeDisabled();
  await review.check();
  await qty.fill("22");
  await expect(review).not.toBeChecked();
  await expect(breakdown.getByText("8 copies", { exact: true })).toBeVisible();
  await review.check();
  await c.getByRole("button", { name: "Add 22 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("print-queue-row")).toHaveCount(3);
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 22 Stickers");
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("A3 sheet has separate stock and adjustable spacing without changing labels", async ({ page }) => {
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  await page.getByLabel("Paper Format", { exact: true }).selectOption("A3");
  await expect(page.getByTestId("a3-stock-notice")).toContainText("297 × 420 mm");
  await expect(page.getByTestId("print-preview")).toContainText("A3 sheet");
  const gap = page.getByLabel("Sticker gap in mm");
  await gap.fill("6");
  const margin = page.getByLabel("Sheet margin in mm");
  await margin.fill("8");
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 1 Stickers");
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
  await page.getByLabel("Paper Format", { exact: true }).selectOption("A4");
  await expect(page.getByTestId("a3-stock-notice")).toHaveCount(0);
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("library, import and settings have consistent left controls on desktop and usable phone navigation", async ({
  page,
}) => {
  await openApp(page);
  const left = page.getByTestId("library-controls"),
    right = page.getByTestId("library-content");
  // Wait for the layout to settle (fonts and responsive layout can finish after the first measurement).
  const assertLeft = async (x, y) => {
    await expect
      .poll(async () => {
        const a = await x.boundingBox(),
          b = await y.boundingBox();
        return a && b ? a.x + a.width - b.x : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(1);
  };
  await assertLeft(left, right);
  await expect(left.getByPlaceholder("Search equipment by SKU or name...")).toBeVisible();
  await page.setViewportSize({ width: 768, height: 1024 });
  await assertLeft(left, right);
  await page.setViewportSize({ width: 1440, height: 900 });
  await nav(page, /Import/).click();
  await assertLeft(page.getByTestId("import-controls"), page.getByTestId("import-content"));
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await assertLeft(page.getByTestId("settings-controls"), page.getByTestId("settings-content"));
  await page.setViewportSize({ width: 390, height: 650 });
  await expect(page.getByTestId("settings-controls")).toBeInViewport();
  await expect(page.getByTestId("settings-content")).toBeInViewport();
});

test("production tools separate inputs from preview and stack safely on narrow screens", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  const tools = page.getByTestId("production-controls");
  const left = async (a, b) => {
    await expect
      .poll(async () => {
        const x = await a.boundingBox(),
          y = await b.boundingBox();
        return x && y ? x.x + x.width - y.x : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(1);
  };
  const above = async (a, b) => {
    await expect
      .poll(async () => {
        const x = await a.boundingBox(),
          y = await b.boundingBox();
        return x && y ? x.y + x.height - y.y : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(1);
  };
  await tools.getByRole("button", { name: "Dimensions", exact: true }).click();
  await left(page.getByTestId("dimensions-controls"), page.getByTestId("dimensions-preview"));
  await page.getByLabel("Paper", { exact: true }).selectOption("A3");
  await expect(page.getByTestId("dimensions-preview")).toContainText("297 × 420 mm");
  await tools.getByRole("button", { name: "Costs", exact: true }).click();
  await left(page.getByTestId("cost-controls"), page.getByTestId("cost-preview"));
  await tools.getByRole("button", { name: "Placement", exact: true }).click();
  await left(page.getByTestId("placement-controls"), page.getByTestId("placement-preview"));
  await page.setViewportSize({ width: 390, height: 650 });
  await above(page.getByTestId("placement-controls"), page.getByTestId("placement-preview"));
  await expect(tools).toBeInViewport();
});

test("selective dispatch confirms only selected labels and retains the original queue across reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__selectionPrintCalls = [];
    window.desktopPrint = {
      isElectron: true,
      printHtml: async (payload) => {
        window.__selectionPrintCalls.push(payload);
        return { ok: true };
      },
    };
  });
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByLabel("Select multiple sticker sizes", { exact: true }).check();
  await page.getByRole("button", { name: /Lens \/ monitor/ }).click();
  await page.getByRole("button", { name: "Add 2 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  const rows = page.getByTestId("print-queue-row"),
    print = page.getByTestId("primary-print-button");
  await expect(rows).toHaveCount(2);
  await rows.first().getByRole("checkbox").check();
  await page.getByRole("button", { name: "Prepare selected rows (1)", exact: true }).click();
  await expect(print).toContainText("Print 1 Stickers");
  await print.click();
  await expect.poll(() => page.evaluate(() => window.__selectionPrintCalls.length)).toBe(1);
  const html = await page.evaluate(() => window.__selectionPrintCalls[0].html);
  expect(html).toContain('data-template-id="t3"');
  expect(html).not.toContain('data-template-id="t2x"');
  await expect(page.getByRole("button", { name: "Confirm printed (1)", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Confirm printed (1)", exact: true }).click();
  await page.getByRole("button", { name: "Back to full queue", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId("already-printed-warning")).toContainText("1 selected sticker(s) were already printed");
  await rows.nth(1).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Prepare selected rows (1)", exact: true }).click();
  await expect(print).toBeEnabled();
  await expect(page.getByTestId("already-printed-warning")).toHaveCount(0);
  await print.click();
  await expect.poll(() => page.evaluate(() => window.__selectionPrintCalls.length)).toBe(2);
  const second = await page.evaluate(() => window.__selectionPrintCalls[1].html);
  expect(second).toContain('data-template-id="t2x"');
  expect(second).not.toContain('data-template-id="t3"');
  await page.getByRole("button", { name: "Confirm printed (1)", exact: true }).click();
  await page.reload();
  await nav(page, /Print Queue/).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId("already-printed-warning")).toContainText("2 selected sticker(s) were already printed");
  await expect(print).toBeEnabled();
});

test("A3 print-ready PDF uses actual Chromium artwork and does not confirm physical printing", async ({
  page,
  context,
}) => {
  await page.exposeFunction("renderAcceptancePdf", async ({ html }) => {
    const pdfPage = await context.newPage();
    try {
      await pdfPage.setContent(html, { waitUntil: "load" });
      await pdfPage.evaluate(() => document.fonts.ready.then(() => true));
      const pdf = await pdfPage.pdf({ printBackground: true, preferCSSPageSize: true });
      return { ok: true, bytes: Array.from(pdf) };
    } finally {
      await pdfPage.close();
    }
  });
  await page.addInitScript(() => {
    window.__physicalPrintCalls = 0;
    window.desktopPrint = {
      isElectron: true,
      printPdf: (payload) => window.renderAcceptancePdf(payload),
      printHtml: async () => {
        window.__physicalPrintCalls++;
        return { ok: true };
      },
    };
  });
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  await page.getByLabel("Paper Format", { exact: true }).selectOption("A3");
  const button = page.getByRole("button", { name: "Save print-ready PDF", exact: true });
  await expect(button).toBeEnabled();
  const pending = page.waitForEvent("download", { timeout: 15000 }).catch((error) => ({ error }));
  await button.click();
  const result = await pending;
  if (result.error)
    throw new Error(
      "PDF download not produced: " +
        (await page.getByTestId("print-controls").innerText()).slice(-1000) +
        "; " +
        result.error.message
    );
  const download = result;
  expect(download.suggestedFilename()).toMatch(/^babin-artwork-.*\.pdf$/);
  const bytes = await readFile(await download.path()),
    boxes = pdfPageBoxes(bytes);
  expect(boxes).toHaveLength(1);
  expect(Math.abs(boxes[0].widthMm - 297)).toBeLessThanOrEqual(PDF_MM_TOLERANCE);
  expect(Math.abs(boxes[0].heightMm - 420)).toBeLessThanOrEqual(PDF_MM_TOLERANCE);
  await expect(page.getByText("PDF saved: " + download.suggestedFilename(), { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("babin_job_history")));
  expect(saved.events.some((x) => x.type === "note" && x.note.includes(sha256Hex(bytes)))).toBe(true);
  expect(
    saved.events.some((x) => ["printed", "print_submitted", "cut_confirmed", "verified", "applied"].includes(x.type))
  ).toBe(false);
  expect(await page.evaluate(() => window.__physicalPrintCalls)).toBe(0);
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("A4 mixed-size print-ready PDF preserves the sheet and does not submit a physical print", async ({
  page,
  context,
}) => {
  await page.exposeFunction("renderAcceptancePdf", async ({ html }) => {
    const pdfPage = await context.newPage();
    try {
      await pdfPage.setContent(html, { waitUntil: "load" });
      await pdfPage.evaluate(() => document.fonts.ready.then(() => true));
      const pdf = await pdfPage.pdf({ printBackground: true, preferCSSPageSize: true });
      return { ok: true, bytes: Array.from(pdf) };
    } finally {
      await pdfPage.close();
    }
  });
  await page.addInitScript(() => {
    window.__physicalPrintCalls = 0;
    window.desktopPrint = {
      isElectron: true,
      printPdf: (payload) => window.renderAcceptancePdf(payload),
      printHtml: async () => {
        window.__physicalPrintCalls++;
        return { ok: true };
      },
    };
  });
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByLabel("Select multiple sticker sizes", { exact: true }).check();
  await page.getByRole("button", { name: /Lens \/ monitor/ }).click();
  await page.getByRole("button", { name: "Add 2 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  await page.getByLabel("Paper Format", { exact: true }).selectOption("A4");
  const button = page.getByRole("button", { name: "Save print-ready PDF", exact: true });
  await expect(button).toBeEnabled();
  const pending = page.waitForEvent("download", { timeout: 15000 }).catch((error) => ({ error }));
  await button.click();
  const result = await pending;
  if (result.error)
    throw new Error(
      "PDF download not produced: " +
        (await page.getByTestId("print-controls").innerText()).slice(-1000) +
        "; " +
        result.error.message
    );
  const download = result;
  expect(download.suggestedFilename()).toMatch(/^babin-artwork-.*\.pdf$/);
  const bytes = await readFile(await download.path()),
    boxes = pdfPageBoxes(bytes);
  expect(boxes).toHaveLength(1);
  expect(Math.abs(boxes[0].widthMm - 210)).toBeLessThanOrEqual(PDF_MM_TOLERANCE);
  expect(Math.abs(boxes[0].heightMm - 297)).toBeLessThanOrEqual(PDF_MM_TOLERANCE);
  await expect(page.getByText("PDF saved: " + download.suggestedFilename(), { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("babin_job_history")));
  expect(saved.events.some((x) => x.type === "note" && x.note.includes(sha256Hex(bytes)))).toBe(true);
  expect(
    saved.events.some((x) => ["printed", "print_submitted", "cut_confirmed", "verified", "applied"].includes(x.type))
  ).toBe(false);
  expect(await page.evaluate(() => window.__physicalPrintCalls)).toBe(0);
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("Roll print-ready PDF preserves a 70 by 30 mm label without submitting a physical print", async ({
  page,
  context,
}) => {
  await page.exposeFunction("renderAcceptancePdf", async ({ html }) => {
    const pdfPage = await context.newPage();
    try {
      await pdfPage.setContent(html, { waitUntil: "load" });
      await pdfPage.evaluate(() => document.fonts.ready.then(() => true));
      const pdf = await pdfPage.pdf({ printBackground: true, preferCSSPageSize: true });
      return { ok: true, bytes: Array.from(pdf) };
    } finally {
      await pdfPage.close();
    }
  });
  await page.addInitScript(() => {
    window.__physicalPrintCalls = 0;
    window.desktopPrint = {
      isElectron: true,
      printPdf: (payload) => window.renderAcceptancePdf(payload),
      printHtml: async () => {
        window.__physicalPrintCalls++;
        return { ok: true };
      },
    };
  });
  await openApp(page);
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
  await nav(page, /Print Queue/).click();
  await page.getByLabel("Paper Format", { exact: true }).selectOption("Roll");
  const button = page.getByRole("button", { name: "Save print-ready PDF", exact: true });
  await expect(button).toBeEnabled();
  const pending = page.waitForEvent("download", { timeout: 15000 }).catch((error) => ({ error }));
  await button.click();
  const result = await pending;
  if (result.error)
    throw new Error(
      "PDF download not produced: " +
        (await page.getByTestId("print-controls").innerText()).slice(-1000) +
        "; " +
        result.error.message
    );
  const download = result;
  expect(download.suggestedFilename()).toMatch(/^babin-artwork-.*\.pdf$/);
  const bytes = await readFile(await download.path()),
    boxes = pdfPageBoxes(bytes);
  expect(boxes).toHaveLength(1);
  expect(Math.abs(boxes[0].widthMm - 70)).toBeLessThanOrEqual(PDF_MM_TOLERANCE);
  expect(Math.abs(boxes[0].heightMm - 30)).toBeLessThanOrEqual(PDF_MM_TOLERANCE);
  await expect(page.getByText("PDF saved: " + download.suggestedFilename(), { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("babin_job_history")));
  expect(saved.events.some((x) => x.type === "note" && x.note.includes(sha256Hex(bytes)))).toBe(true);
  expect(
    saved.events.some((x) => ["printed", "print_submitted", "cut_confirmed", "verified", "applied"].includes(x.type))
  ).toBe(false);
  expect(await page.evaluate(() => window.__physicalPrintCalls)).toBe(0);
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("bulk delete never removes selected rows hidden by the current filter", async ({ page }) => {
  await openApp(page);
  const camera = page.locator("tr", { hasText: "CAM-FX3-01" });
  const lens = page.locator("tr", { hasText: "LNS-SIG-2470" });
  await camera.getByRole("checkbox").check();
  await lens.getByRole("checkbox").check();
  const search = page.getByPlaceholder("Search equipment by SKU or name...");
  await search.fill("CAM-FX3-01");
  await expect(lens).toHaveCount(0);
  await expect(page.getByText(/1 hidden by filters/)).toBeVisible();
  const selected = page.locator(".studio-library-selection");
  await expect(selected.getByRole("button", { name: "Design 1 selected", exact: true })).toBeVisible();
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("Delete 1 selected items");
    await dialog.accept();
  });
  await selected.getByRole("button", { name: "Delete", exact: true }).click();
  await search.clear();
  await expect(camera).toHaveCount(0);
  await expect(lens).toBeVisible();
  await page.reload();
  await expect(camera).toHaveCount(0);
  await expect(lens).toBeVisible();
});

test("quick search uses a modified slash shortcut rather than a bare slash", async ({ page }) => {
  await openApp(page);
  await page.keyboard.press("/");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Control+/");
  await expect(page.getByRole("dialog").getByRole("combobox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a success message cannot dismiss a persistent error notification", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  await page
    .getByTestId("inventory-file-input")
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  const error = page.locator(".app-toast-error");
  await expect(error).toContainText("Unsupported file type");
  await nav(page, /Library/).click();
  await page.getByTestId("queue-item").first().click();
  await expect(page.locator(".app-toast-success")).toBeVisible();
  await expect(error).toBeVisible();
  await error.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(error).toHaveCount(0);
});

test("undo restores a removed queue line but never overwrites a newer quantity edit", async ({ page }) => {
  await openApp(page);
  const rows = page.locator("tbody tr");
  await rows.nth(0).getByTestId("queue-item").click();
  await rows.nth(1).getByTestId("queue-item").click();
  await nav(page, /Print Queue/).click();
  const queueRows = page.getByTestId("print-queue-row");
  await expect(queueRows).toHaveCount(2);
  await queueRows.first().getByTitle("Remove from queue").click();
  await expect(queueRows).toHaveCount(1);
  const undo = page.getByRole("button", { name: "Undo removal", exact: true });
  await undo.click();
  await expect(queueRows).toHaveCount(2);
  await queueRows.first().getByTitle("Remove from queue").click();
  await expect(undo).toBeVisible();
  const qty = queueRows.first().getByRole("spinbutton");
  await qty.fill("3");
  await qty.press("Enter");
  await expect(undo).toHaveCount(0);
  await expect(queueRows).toHaveCount(1);
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 3 Stickers");
});

test("item dialog restores focus and confirms discarding unsaved input", async ({ page }) => {
  await openApp(page);
  const add = page.getByRole("button", { name: "Add Item" });
  await add.click();
  const name = page.getByTestId("item-name-input");
  await expect(name).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(add).toBeFocused();
  await add.click();
  await name.fill("Unsaved synthetic equipment");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Escape");
  await expect(name).toHaveValue("Unsaved synthetic equipment");
  page.once("dialog", (dialog) => dialog.accept());
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(add).toBeFocused();
  await expect(page.getByText("Unsaved synthetic equipment", { exact: true })).toHaveCount(0);
});

test("quick search selects a partial match before Enter queues it", async ({ page }) => {
  await openApp(page);
  const trigger = page.getByRole("button", { name: "Quick Scan", exact: true });
  await trigger.click();
  const search = page.getByRole("dialog").getByRole("combobox");
  await expect(search).toBeFocused();
  await search.fill("FX3");
  await search.press("Enter");
  await expect(search).toBeVisible();
  await expect(search).toHaveAttribute("aria-activedescendant", "quick-search-option-0");
  await search.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 1 Stickers");
});

test("an explicitly empty inventory cannot queue or directly print demo equipment", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("babin_sticker_items", "[]");
    localStorage.setItem("babin_sticker_queue", "[]");
  });
  await page.goto("/");
  await nav(page, /Designer/).click();
  await expect(page.getByText("No equipment selected. Add or choose equipment in the Library.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Print Now/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Add .* to Print Queue/ })).toBeDisabled();
  await expect(page.getByTestId("designer-preview").getByText("CAM-FX3-01")).toHaveCount(0);
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("print-queue-row")).toHaveCount(0);
});

test("sheet reuse presets preserve manually marked areas and require renewed safety confirmation", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("queue-item").first().click();
  await nav(page, /Print Queue/).click();
  await page.getByLabel("First sheet is partly used").check();
  const grid = page.getByRole("group", { name: "Used areas of the sheet" });
  const last = grid.getByRole("button").last();
  await last.focus();
  await last.press("Space");
  await expect(last).toHaveAttribute("aria-pressed", "true");
  const safety = page.getByLabel(/The backing is flat/);
  await safety.check();
  await page.getByRole("button", { name: "Top third used", exact: true }).click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await expect(grid.getByRole("button").first()).toHaveAttribute("aria-pressed", "true");
  await expect(safety).not.toBeChecked();
  await expect(page.getByTestId("primary-print-button")).toBeDisabled();
});

test("invalid cutter profiles block both calibration test files on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await page.getByRole("tab", { name: "Printing" }).click();
  const step = page.getByRole("button", { name: /Cutter profile/ }).first();
  await step.scrollIntoViewIfNeeded();
  expect((await step.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.getByLabel("HP-GL units per mm").fill("0");
  await page.getByRole("button", { name: /Test files/ }).click();
  await expect(page.getByRole("button", { name: "Measure test (.plt)" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Alignment test (.plt)" })).toBeDisabled();
});

test("spreadsheet import moves keyboard focus to the column mapping heading", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  await page.getByTestId("inventory-file-input").setInputFiles({
    name: "focus-inventory.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Name,SKU,Category\nSynthetic lens,FOCUS-01,Lens\n"),
  });
  await expect(page.getByRole("heading", { name: "Map Columns" })).toBeFocused();
});

test("printer type changes require discarding old calibration measurements", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await page.getByRole("tab", { name: "Printing" }).click();
  await page
    .getByRole("button", { name: /Measurements/ })
    .first()
    .click();
  await page.locator("#cal-rx").fill("99");
  await page
    .getByRole("button", { name: /Printer profile/ })
    .first()
    .click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByLabel("Printer type").selectOption("letter");
  await page
    .getByRole("button", { name: /Measurements/ })
    .first()
    .click();
  await expect(page.locator("#cal-rx")).toHaveValue("99");
  await page
    .getByRole("button", { name: /Printer profile/ })
    .first()
    .click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Printer type").selectOption("letter");
  await page
    .getByRole("button", { name: /Measurements/ })
    .first()
    .click();
  await expect(page.locator("#cal-rx")).toHaveValue("");
});

test("resetting a layout draft can be undone without creating print labels", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await page.getByRole("button", { name: "Layout draft", exact: true }).click();
  await page.getByRole("button", { name: "Layout logo", exact: true }).focus();
  await page.keyboard.press("ArrowLeft");
  const x = page.getByLabel("Selected X (mm)", { exact: true });
  const moved = await x.inputValue();
  expect(moved).not.toBe("4");
  await page.getByRole("button", { name: "Reset draft", exact: true }).click();
  await expect(x).toHaveValue("4");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(x).toHaveValue(moved);
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});

test("phone search has usable controls and blank designer quantity never queues a label", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByRole("button", { name: "Quick Scan", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "Close quick search" });
  await expect(close).toBeVisible();
  expect((await close.boundingBox()).height).toBeGreaterThanOrEqual(36);
  await close.click();
  await nav(page, /Designer/).click();
  const qty = page.getByLabel("Sticker quantity");
  await qty.fill("");
  await expect(qty).toHaveValue("");
  await expect(page.getByRole("button", { name: /Add .* to Print Queue/ })).toBeDisabled();
  await qty.fill("2");
  await expect(page.getByRole("button", { name: "Add 2 to Print Queue" })).toBeEnabled();
});

test("inventory quantity remains editable and refuses an empty value", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Add Item" }).click();
  const qty = page.locator("#itemQuantityInput");
  await qty.fill("");
  await expect(qty).toHaveValue("");
  await expect(page.getByRole("button", { name: "Save Item" })).toBeDisabled();
  await qty.fill("3");
  await expect(page.getByRole("button", { name: "Save Item" })).toBeEnabled();
});

test("import duplicate acknowledgement is specific to the reviewed selection", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  await page.getByTestId("inventory-file-input").setInputFiles({
    name: "duplicate-review.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Name,SKU,Category\nFirst,DUP-01,Lens\nSecond,DUP-01,Lens\n"),
  });
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  const acknowledge = page.getByLabel(/I acknowledge duplicate SKUs/);
  const confirm = page.getByRole("button", { name: /Confirm Safe Merge/ });
  await expect(confirm).toBeDisabled();
  await acknowledge.check();
  await expect(confirm).toBeEnabled();
  await page.getByRole("button", { name: "Back to Mapping" }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await expect(acknowledge).not.toBeChecked();
  await expect(confirm).toBeDisabled();
});
