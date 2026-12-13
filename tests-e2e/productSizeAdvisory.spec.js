import { test, expect } from "@playwright/test";

test("product size references remain advisory and do not change saved preferences or queue", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();

  async function addAndOpen(name, sku) {
    await page.getByTestId("add-item").click();
    await page.getByTestId("item-name-input").fill(name);
    await page.getByTestId("item-sku-input").fill(sku);
    await page.getByRole("button", { name: "Save Item", exact: true }).click();
    const row = page.locator("tr", { hasText: sku });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Sizes", exact: true }).click();
    return page.getByTestId("library-batch-controls");
  }

  const advisory = page.getByTestId("product-size-advisory");
  let panel = await addAndOpen("Sony FX3A Camera Kit", "E2E-SIZE-01");
  await expect(advisory).toContainText("51 × 25 mm");
  await expect(advisory).toContainText("Matching preset: Equipment Tag.");
  await panel.getByLabel("Select size Equipment Tag", { exact: true }).uncheck();
  await panel.getByLabel("Select size Studio Flagship", { exact: true }).check();
  await panel.getByRole("button", { name: "Save preferred sizes", exact: true }).click();
  await panel.getByRole("button", { name: "Close size controls", exact: true }).click();
  await page.reload();
  await page.locator("tr", { hasText: "E2E-SIZE-01" }).getByRole("button", { name: "Sizes", exact: true }).click();
  await expect(panel.getByLabel("Select size Equipment Tag", { exact: true })).not.toBeChecked();
  await expect(panel.getByLabel("Select size Studio Flagship", { exact: true })).toBeChecked();
  await expect(advisory).toContainText("Your selected sizes are unchanged.");
  await panel.getByRole("button", { name: "Close size controls", exact: true }).click();

  panel = await addAndOpen("Red Komodo X Body", "E2E-SIZE-02");
  await expect(advisory).toContainText("51 × 19 mm");
  await expect(advisory).toContainText("No exact matching preset.");
  await panel.getByRole("button", { name: "Close size controls", exact: true }).click();

  panel = await addAndOpen("Sony Alpha 7V A7V", "E2E-SIZE-03");
  await expect(advisory).toContainText("Incomplete or conflicting reference.");
  await panel.getByRole("button", { name: "Close size controls", exact: true }).click();

  await page
    .locator("nav")
    .getByRole("button", { name: /Print Queue/ })
    .click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});
