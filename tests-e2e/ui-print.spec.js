// Browser checks for the Print Queue restyle (DESIGN_PLAN D3, F3.6): the empty state, the clear-queue
// confirmation, the quantity stepper (typing "15" keeps 15), the used-area lattice keyboard model, and the
// primary button staying in view on a phone-sized window. Each test seeds the queue in browser storage.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

const ITEM = {
  id: "demo-1",
  sku: "CAM-FX3-01",
  name: "Sony FX3 Cinema Line Camera Kit",
  category: "Camera",
};

async function openApp(page, queue = null) {
  if (queue) {
    await page.addInitScript((seed) => {
      localStorage.setItem("babin_sticker_queue", JSON.stringify(seed));
    }, queue);
  }
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
}

test("an empty queue explains itself and offers the Library and test labels", async ({ page }) => {
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
  // The header brand also says "Go to Library", so the queue's own action is found inside the rail.
  const rail = page.getByTestId("print-scroll-area");
  await expect(rail.getByRole("button", { name: "Go to Library", exact: true })).toBeVisible();
  await expect(rail.getByRole("button", { name: "Add test labels", exact: true })).toBeVisible();
  await expect(page.getByTestId("primary-print-button")).toBeDisabled();
});

test("clearing the queue asks first, in a dialog, and keeps the queue when cancelled", async ({ page }) => {
  await openApp(page, [{ item: ITEM, templateId: "t3", qty: 2 }]);
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("1 equipment entries queued")).toBeVisible();

  await page.getByRole("button", { name: "Queue actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Clear queue", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Clear the print queue?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Remove 1 queue entry (2 labels)?");
  await dialog.getByRole("button", { name: "Keep queue", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("1 equipment entries queued")).toBeVisible();

  await page.getByRole("button", { name: "Queue actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Clear queue", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Clear queue", exact: true }).click();
  await expect(page.getByText("Print queue cleared")).toBeVisible();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});

test("a typed quantity is kept while typing and committed on Enter", async ({ page }) => {
  await openApp(page, [{ item: ITEM, templateId: "t3", qty: 1 }]);
  await nav(page, /Print Queue/).click();
  // The queue row labels its quantity field "Quantity for <sku> <template>", as main does (importCopies.spec.js relies on it).
  const field = page.getByLabel(`Quantity for ${ITEM.sku}`);
  await field.fill("15");
  await field.press("Enter");
  await expect(field).toHaveValue("15");
  await expect(page.getByRole("button", { name: "Print 15 Stickers", exact: false })).toBeVisible();
});

test("the used-area lattice has one tab stop, moves with arrows and marks with Space", async ({ page }) => {
  await openApp(page, [{ item: ITEM, templateId: "t3", qty: 1 }]);
  await nav(page, /Print Queue/).click();
  await page.locator("summary", { hasText: "Used areas" }).click();
  await page.getByLabel("First sheet is partly used", { exact: true }).check();

  const grid = page.getByRole("group", { name: "Used areas of the sheet" });
  await expect(grid).toBeVisible();
  await expect(grid.locator("[tabindex='0']")).toHaveCount(1);

  const first = grid.getByRole("button", { name: "Row 1, column 1: free", exact: true });
  await first.focus();
  await page.keyboard.press("ArrowRight");
  const second = grid.getByRole("button", { name: "Row 1, column 2: free", exact: true });
  await expect(second).toBeFocused();
  await page.keyboard.press("Space");
  await expect(grid.getByRole("button", { name: "Row 1, column 2: used", exact: true })).toBeVisible();
  await expect(grid.getByRole("button", { name: "Row 1, column 2: used", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
});

test("the primary print button stays in view on a phone-sized window", async ({ page }) => {
  await openApp(page, [{ item: ITEM, templateId: "t3", qty: 2 }]);
  await nav(page, /Print Queue/).click();
  const button = page.getByTestId("primary-print-button");
  await expect(button).toHaveText(/Print 2 Stickers/);
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 600 },
    { width: 390, height: 650 },
  ]) {
    await page.setViewportSize(size);
    await expect(button).toBeInViewport();
  }
});

test("the preview holds no buttons, and the status comes before the queue", async ({ page }) => {
  await openApp(page, [{ item: ITEM, templateId: "t3", qty: 1 }]);
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("print-preview").getByRole("button")).toHaveCount(0);
  await expect(
    page.getByTestId("print-controls").getByRole("button", { name: "Next page", exact: true })
  ).toBeVisible();
  const status = await page.getByRole("heading", { name: "Job status" }).boundingBox();
  const queue = await page.getByRole("heading", { name: /Print Queue \(/ }).boundingBox();
  expect(status.y).toBeLessThan(queue.y);
});
