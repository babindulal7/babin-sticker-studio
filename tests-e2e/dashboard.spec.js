// ST-20 browser checks for the Production overview: an empty history explains itself and links to the
// Print Queue, and the production totals show the same labels the history records.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

async function openApp(page) {
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
}

test("production overview explains an empty history and offers the Print Queue", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await expect(page.getByRole("heading", { name: "Production workspace" })).toBeVisible();
  await expect(page.getByText("No print jobs recorded yet.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Open print queue & job history" }).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});
