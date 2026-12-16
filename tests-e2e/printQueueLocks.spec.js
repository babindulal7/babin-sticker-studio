// Quantity and numbering on the Print Queue: they stay on screen, locked with a reason, while a selection job is
// prepared, and they work again after "Back to full queue".
import { test, expect } from "@playwright/test";

const SEED = [
  {
    item: { id: "demo-1", sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" },
    templateId: "t3",
    qty: 2,
  },
  {
    item: { id: "demo-2", sku: "CAM-FX3-02", name: "Second test camera", category: "Camera" },
    templateId: "t3",
    qty: 1,
  },
];

function seedQueue(entries) {
  window.localStorage.setItem("babin_sticker_queue", JSON.stringify(entries));
}

test("quantity and numbering are locked with a reason during a selection job, then work again", async ({ page }) => {
  await page.addInitScript(seedQueue, SEED);
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("nav")
    .getByRole("button", { name: /Print Queue/ })
    .first()
    .click();

  // The first queue row is CAM-FX3-01 (quantity 2); every check below is scoped to that row.
  const row = page.getByTestId("print-queue-row").first();
  const increase = row.locator('button[aria-label^="Increase quantity of"]');
  const remove = row.locator('button[aria-label^="Remove "]');
  const numbering = row.getByRole("button", { name: "Numbering", exact: true });
  await expect(increase).toBeEnabled();
  await expect(remove).toBeEnabled();
  await expect(numbering).toBeEnabled();

  await page.getByRole("checkbox", { name: /Select queue row CAM-FX3-01/ }).check();
  await page.getByRole("button", { name: "Prepare selected rows (1)", exact: true }).click();
  await expect(page.getByTestId("selection-job")).toBeVisible();

  // Locked, not hidden: quantity and Remove stay on screen, disabled, and say why. Numbering stays on screen too,
  // disabled: a prepared selection holds repacked copies, so numbering is not offered on them until the full queue
  // returns.
  await expect(increase).toBeDisabled();
  await expect(increase).toHaveAttribute("title", /Back to full queue/);
  await expect(remove).toBeDisabled();
  await expect(numbering).toBeDisabled();
  await expect(numbering).toHaveAttribute("title", /Numbering is not offered on selected copies/);
  await expect(
    page.getByText("Quantity and numbering are paused while a selection is prepared", { exact: false })
  ).toBeVisible();

  await page.getByRole("button", { name: "Back to full queue", exact: true }).click();
  await expect(increase).toBeEnabled();
  await expect(remove).toBeEnabled();
  await expect(numbering).toBeEnabled();
});
