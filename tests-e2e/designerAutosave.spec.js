// The Designer saves a design as it changes: nothing depends on pressing "Save current design", and a design is still
// there after the app is closed and opened again. Opening an item without changing it saves nothing.
import { test, expect } from "@playwright/test";

const DESIGNS_KEY = "babin_product_designs_v1";

// The Designer opens on the first sample item (CAM-FX3-01, key demo-1). Seeded rows are stored before the Designer
// opens, for a test that needs another product to have a saved design already.
async function openDesigner(page, seededRows = null) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  if (seededRows) {
    await page.evaluate(
      ([key, rows]) => window.localStorage.setItem(key, JSON.stringify({ version: 1, rows })),
      [DESIGNS_KEY, seededRows]
    );
    await page.reload();
    await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  }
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

// The saved design of one product key (demo-1 is the camera, demo-2 the lens), or null.
const savedDraft = async (page, key) => (await savedRows(page)).find((row) => row.key === key)?.draft ?? null;

const quantityField = (page) => page.getByRole("textbox", { name: "Sticker quantity", exact: true });
const designerName = (page) => page.getByTestId("designer-controls").getByTestId("designer-equipment-name");

// A lens with a saved dark, single-copy design. It is seeded so that a stray write for the camera would show on it.
const LENS_DESIGN = {
  key: "demo-2",
  sku: "LNS-SIG-2470",
  draft: {
    sizes: ["t3"],
    quantity: 1,
    options: { theme: "dark", codeType: "qr", logoPlacement: "left", fontScale: "standard" },
    numbered: false,
    smart: false,
  },
};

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

// A: the Designer moves to another product from outside (QuickSearch). The form then shows that product's design, and
// nothing edited on the camera is written for the lens.
test("a change made on one product is never written for another after the Designer moves to it", async ({ page }) => {
  await openDesigner(page, [LENS_DESIGN]);
  await page.getByRole("radio", { name: "Yellow" }).click();
  await quantityField(page).fill("8");
  await quantityField(page).press("Enter");
  await expect.poll(async () => (await savedDraft(page, "demo-1"))?.options.theme).toBe("warning");

  await page
    .getByRole("button", { name: /Quick Scan/ })
    .first()
    .click();
  await page.locator("#quick-search-input").fill("LNS-SIG-2470");
  await page.getByRole("button", { name: /^Open Sigma .* in Designer$/ }).click();
  await expect(designerName(page)).toHaveText(/Sigma 24-70mm/);

  await page.getByRole("button", { name: "Previous equipment record" }).click();
  await expect(designerName(page)).toHaveText(/Sony FX3/);
  // The lens keeps its own saved design, and the camera keeps its edit.
  expect(await savedDraft(page, "demo-2")).toMatchObject({ quantity: 1, options: { theme: "dark" } });
  expect(await savedDraft(page, "demo-1")).toMatchObject({ quantity: 8, options: { theme: "warning" } });
});

// B: a change made just before switching to a manual section is saved, and it is shown again on Products.
test("a change made just before Rack & Shelf is saved, and is still there on Products", async ({ page }) => {
  await openDesigner(page);
  const tabs = page.getByRole("group", { name: "Sticker designer tabs" });
  await page.getByRole("radio", { name: "Yellow" }).click();
  await tabs.getByRole("button", { name: "Rack & Shelf" }).click();
  await expect(page.getByTestId("manual-label-form")).toBeVisible();
  await tabs.getByRole("button", { name: "Products" }).click();
  await expect(page.getByRole("radio", { name: "Yellow" })).toHaveAttribute("aria-checked", "true");
  await expect.poll(async () => (await savedRows(page)).map((row) => row.draft.options.theme)).toEqual(["warning"]);
});

// C: turning on numbering or a smart-size job does not remove the saved design, even when the Designer then moves on.
test("numbered and smart-size jobs leave the saved design in place", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("radio", { name: "Yellow" }).click();
  await quantityField(page).fill("2");
  await quantityField(page).press("Enter");
  await expect.poll(async () => (await savedDraft(page, "demo-1"))?.quantity).toBe(2);

  const controls = page.getByTestId("designer-controls");
  await controls.getByLabel("Number each copy").check();
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await page.getByRole("button", { name: "Previous equipment record" }).click();
  await expect(designerName(page)).toHaveText(/Sony FX3/);
  expect(await savedDraft(page, "demo-1")).toMatchObject({ quantity: 2, options: { theme: "warning" } });

  await controls.getByLabel("Number each copy").uncheck();
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await controls.getByLabel("Smart 7-step size distribution").check();
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await page.getByRole("button", { name: "Previous equipment record" }).click();
  await expect(designerName(page)).toHaveText(/Sony FX3/);
  expect(await savedDraft(page, "demo-1")).toMatchObject({ quantity: 2, options: { theme: "warning" } });
});

// D: moving between products without a change writes nothing for the product left.
test("moving to another product without a change saves nothing", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await expect(designerName(page)).not.toHaveText(/Sony FX3/);
  await page.getByRole("button", { name: "Previous equipment record" }).click();
  await expect(designerName(page)).toHaveText(/Sony FX3/);
  // Longer than the autosave wait, so a save made on leaving would have happened by now.
  await page.waitForTimeout(1200);
  expect(await savedRows(page)).toEqual([]);
});

// E: a change made inside the autosave wait is written when the page is hidden or goes away, not lost.
test("a change made just before the page is hidden is written at once", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("radio", { name: "Yellow" }).click();
  // Read in the same task as the page-hide event: the write has to have started by the time the handler returns.
  const rows = await page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw).rows : [];
  }, DESIGNS_KEY);
  expect(rows.map((row) => row.draft.options.theme)).toEqual(["warning"]);
});

test("a change made just before the tab is hidden is written at once", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("radio", { name: "Yellow" }).click();
  const rows = await page.evaluate((key) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.visibilityState;
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw).rows : [];
  }, DESIGNS_KEY);
  expect(rows.map((row) => row.draft.options.theme)).toEqual(["warning"]);
});

test("a change made just before the page reloads is saved to storage before the reload", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("radio", { name: "Yellow" }).click();
  await page.reload();
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await expect.poll(async () => (await savedRows(page)).map((row) => row.draft.options.theme)).toEqual(["warning"]);
});
