// ST-C09 on a roll: the print summary says how much roll a job uses, as an estimate; and the custom-size check on a roll is
// made at the resolution of the roll stock loaded.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// Queues one sample item from the Library and opens the Print Queue, as the other print tests do.
async function queueOneLabel(page) {
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByRole("button", { name: /Add 1 to Print Queue/ }).click();
  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
}

test("a roll job says how much roll it uses, and says that the figure is an estimate", async ({ page }) => {
  await queueOneLabel(page);
  await page.getByLabel("Paper Format").selectOption("Roll");
  await expect(page.getByText(/about \d+(\.\d+)? (mm|m) of roll \(estimate\)/)).toBeVisible();
});

test("the custom-size check on a roll is made at the resolution of the roll stock loaded", async ({ page }) => {
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await nav(page, /Production/).click();
  await page.getByRole("button", { name: "Dimensions", exact: true }).click();
  await page.getByLabel("Paper", { exact: true }).selectOption("Roll");
  await page.getByLabel("Actual asset tag").fill("CAM-FX3-01");
  // At 25 × 25 mm the code's square is 0.310 mm: under the 0.375 mm a 203 dpi roll needs, over the 0.254 mm a 300 dpi roll needs.
  await page.getByLabel("Width (mm)", { exact: true }).fill("25");
  await page.getByLabel("Height (mm)", { exact: true }).fill("25");
  // No loaded roll stock sets a resolution yet, so the check uses the coarser figure and says so, and the code fails.
  await expect(page.getByTestId("roll-check-basis")).toContainText("no loaded roll stock sets a resolution");
  await expect(page.getByTestId("dimensions-preview")).toContainText("Size check failed");

  // The roll stock's resolution is set on the Print page, reached from the Library as the print tests reach it. (A reload
  // would reopen the Production page the app was on, so the page is not reloaded here.)
  await nav(page, /Library/).click();
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByRole("button", { name: /Add 1 to Print Queue/ }).click();
  await nav(page, /Print Queue/).click();
  await page.getByLabel("Paper Format").selectOption("Roll");
  await page.getByText("Edit this stock profile").click();
  await page.getByLabel("Print resolution, dpi").fill("300");
  await page.getByRole("button", { name: "Save changes" }).click();

  await nav(page, /Production/).click();
  await page.getByRole("button", { name: "Dimensions", exact: true }).click();
  await page.getByLabel("Paper", { exact: true }).selectOption("Roll");
  await page.getByLabel("Actual asset tag").fill("CAM-FX3-01");
  await page.getByLabel("Width (mm)").fill("25");
  await page.getByLabel("Height (mm)").fill("25");
  // The same 25 × 25 mm code now passes: the check reads the stock's 300 dpi, so it is not the coarser figure.
  await expect(page.getByTestId("roll-check-basis")).toContainText(
    "Checked at 300 dpi, the resolution of the loaded roll stock."
  );
  await expect(page.getByTestId("dimensions-preview")).toContainText("Size check passed");
});
