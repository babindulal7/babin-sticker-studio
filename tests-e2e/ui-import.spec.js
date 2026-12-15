// Browser checks for the restyled Import screen (DESIGN_PLAN D4, F3): the one primary verb per step, inline file
// errors, reasons beside a disabled primary, focus moving to each step's heading, selection in the preview, the
// touch-target size of the controls, and no horizontal scroll on the rail width. Import is in the More sheet on
// the phone bar, so these run at the desktop and rail widths only.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

const WIDTHS = {
  full: { width: 1440, height: 900 },
  rail: { width: 820, height: 1180 },
};

async function openImport(page, size = WIDTHS.full) {
  await page.setViewportSize(size);
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await nav(page, /Import/).click();
  await expect(page.getByRole("heading", { level: 2, name: "Import equipment data" })).toBeVisible();
}

async function chooseCsv(page, text, name = "ui-import.csv") {
  await page.getByTestId("inventory-file-input").setInputFiles({
    name,
    mimeType: "text/csv",
    buffer: Buffer.from(text, "utf8"),
  });
}

test("the upload step has one 56 px primary verb and a template download", async ({ page }) => {
  await openImport(page);
  const choose = page.getByRole("button", { name: "Choose file", exact: true });
  await expect(choose).toBeVisible();
  const box = await choose.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(56);
  await expect(page.getByRole("button", { name: "Download CSV template" })).toBeVisible();
  await expect(page.getByText("Other import sources", { exact: true })).toBeVisible();
});

test("an unsupported file is refused inline, not as a toast", async ({ page }) => {
  await openImport(page);
  await page.getByTestId("inventory-file-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a spreadsheet", "utf8"),
  });
  await expect(page.getByRole("alert").filter({ hasText: "Unsupported file type" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose another file" })).toBeVisible();
  await expect(page.locator(".app-toast")).toHaveCount(0);
});

// Each step has one visible primary verb, and it is the 56 px tall one.
async function expectOnePrimaryVerb(page, name) {
  const primary = page.locator("main .ui-btn-primary").filter({ visible: true });
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveText(name);
  const box = await primary.boundingBox();
  expect(Math.round(box.height)).toBe(56);
}

test("every import step has one visible primary verb, 56 px tall", async ({ page }) => {
  await openImport(page);
  await expectOnePrimaryVerb(page, "Choose file");
  await chooseCsv(page, "Item Name,SKU,Category\nE2E-VERB-01,Lighting\n");
  await expect(page.getByRole("heading", { level: 2, name: "Map columns" })).toBeVisible();
  await expectOnePrimaryVerb(page, /Analyze & Preview/);
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Import validation and diff preview" })).toBeVisible();
  await expectOnePrimaryVerb(page, /Confirm Safe Merge/);
});

test("a previewed legacy migration adds no second primary verb to the upload step", async ({ page }) => {
  await openImport(page);
  const panel = page.getByTestId("legacy-migration");
  await panel.getByText("Legacy app migration", { exact: true }).click();
  const item = {
    id: "legacy-ui",
    sku: "LEGACY-UI-01",
    name: "Legacy UI camera",
    category: "Camera",
    quantity: 1,
    isPrinted: true,
  };
  await panel.getByLabel("Legacy JSON file").setInputFiles({
    name: "legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ br_items: [item], br_queue: [] })),
  });
  await expect(panel.getByTestId("legacy-summary")).toContainText("1 new items");
  await expect(panel.getByRole("button", { name: "Import reviewed legacy records" })).toBeDisabled();
  await expectOnePrimaryVerb(page, "Choose file");
});

test("the map step says why Analyze & Preview is disabled and names each select", async ({ page }) => {
  await openImport(page);
  // A SKU is optional now (the app makes one for each valid row), so the gate needs an Item Name column.
  await chooseCsv(page, "SKU,Category\nE2E-MAP-01,Lighting\n");
  await expect(page.getByRole("heading", { level: 2, name: "Map columns" })).toBeVisible();
  await expect(page.getByLabel("Spreadsheet column for Item Name")).toBeVisible();
  const analyze = page.getByRole("button", { name: /Analyze & Preview/ });
  await expect(analyze).toBeDisabled();
  await expect(page.getByText("Match Item Name to continue.", { exact: true })).toBeVisible();
});

test("focus moves to each step's heading and the preview selection gates Confirm", async ({ page }) => {
  await openImport(page);
  await chooseCsv(page, "Item Name,SKU,Category\nE2E Preview Light,E2E-PREV-01,Lighting\n");
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();

  const heading = page.getByRole("heading", { level: 2, name: "Import validation and diff preview" });
  await expect(heading).toBeFocused();

  const row = page.locator("tr", { hasText: "E2E-PREV-01" });
  await expect(row.getByText("New", { exact: true })).toBeVisible();

  const confirm = page.getByRole("button", { name: /Confirm Safe Merge/ });
  await expect(confirm).toBeEnabled();
  await expect(page.getByRole("button", { name: "Confirm Safe Merge (1 items)" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Select row E2E-PREV-01" }).uncheck();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText("Select at least one valid row.", { exact: true })).toBeVisible();
});

test("the catalog preview disclosure has its text summary and its file input", async ({ page }) => {
  await openImport(page);
  await expect(page.getByText("Equipment & location label preview", { exact: true })).toBeVisible();
  await expect(page.getByTestId("label-catalog-input")).toHaveCount(1);
});

test("every visible control on the import screen is at least 44 px", async ({ page }) => {
  await openImport(page);
  const small = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        "main button, main select, main summary, main input:not([type=checkbox]):not([type=file]):not(.sr-only)"
      ),
    ]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44);
      })
      .map((el) => (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40))
  );
  expect(small).toEqual([]);
});

test("the import screen has no horizontal scroll on the rail width", async ({ page }) => {
  await openImport(page, WIDTHS.rail);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("mapping and preview table layout controls do not change import selection", async ({ page }) => {
  await openImport(page, { width: 1920, height: 1080 });
  await chooseCsv(page, "Item Name,SKU,Category\nSynthetic Layout Camera,LAYOUT-01,Camera\n");
  const mapping = page.getByRole("group", { name: "Mapping table layout" });
  await expect(mapping).toBeVisible();
  const mappingHandle = page.getByRole("separator", { name: "Resize App field column" });
  await mappingHandle.focus();
  await mappingHandle.press("ArrowRight");
  await expect(mappingHandle).toHaveAttribute("aria-valuenow", "210");
  await mapping.getByLabel("Row density").selectOption("comfortable");
  await expect(page.locator(".imp-adjustable-table")).toHaveAttribute("data-density", "comfortable");
  await mapping.getByRole("button", { name: "Reset layout" }).click();
  await expect(mappingHandle).toHaveAttribute("aria-valuenow", "200");
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  const preview = page.getByRole("group", { name: "Preview table layout" });
  await preview.getByRole("button", { name: "Fit columns" }).click();
  await preview.getByLabel("Row density").selectOption("compact");
  await expect(page.locator(".imp-adjustable-table")).toHaveAttribute("data-density", "compact");
  await expect(page.getByRole("checkbox", { name: "Select row LAYOUT-01" })).toBeChecked();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge/ })).toBeEnabled();
});
