// The Designer saves a design as it changes: nothing depends on pressing "Save current design", and a design is still
// there after the app is closed and opened again. Opening an item without changing it saves nothing.
import { test, expect } from "@playwright/test";

const DESIGNS_KEY = "babin_product_designs_v1";

async function openDesigner(page) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("nav")
    .getByRole("button", { name: /^Designer/ })
    .first()
    .click();
  await expect(page.getByRole("radio", { name: "Yellow" })).toBeVisible();
}

// The saved designs as the app wrote them to browser storage: [{ key, sku, draft }].
const savedRows = (page) =>
  page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw).rows : [];
  }, DESIGNS_KEY);

test("a design change is saved without pressing Save, and is still there after a reload", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("radio", { name: "Yellow" }).click();
  await expect(page.getByRole("radio", { name: "Yellow" })).toHaveAttribute("aria-checked", "true");

  await expect.poll(async () => (await savedRows(page)).map((row) => row.draft.options.theme)).toEqual(["warning"]);

  await page.reload();
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("nav")
    .getByRole("button", { name: /^Designer/ })
    .first()
    .click();
  await expect(page.getByRole("radio", { name: "Yellow" })).toHaveAttribute("aria-checked", "true");
});

test("leaving the Designer straight after a change still saves it", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("radio", { name: "Black" }).click();
  await page
    .locator("nav")
    .getByRole("button", { name: /Print Queue/ })
    .first()
    .click();
  await expect.poll(async () => (await savedRows(page)).map((row) => row.draft.options.theme)).toEqual(["dark"]);
});

test("opening an item without changing its design saves nothing", async ({ page }) => {
  await openDesigner(page);
  // Longer than the autosave wait, so a save triggered by merely opening the item would have happened by now.
  await page.waitForTimeout(1200);
  expect(await savedRows(page)).toEqual([]);
});
