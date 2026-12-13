import { test, expect } from "@playwright/test";

test("verified legacy geometry loads into read-only proof, not production queue", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await page
    .locator("nav")
    .getByRole("button", { name: /Production/ })
    .click();
  await page.getByTestId("production-controls").getByRole("button", { name: "Dimensions", exact: true }).click();
  const controls = page.getByTestId("dimensions-controls");
  const legacy = page.getByTestId("legacy-geometry-proofs");
  for (const [w, h] of [
    [35, 18],
    [60, 22],
  ]) {
    await legacy.getByRole("button", { name: `${w} × ${h} mm`, exact: true }).click();
    await expect(controls.getByLabel("Width (mm)", { exact: true })).toHaveValue(String(w));
    await expect(controls.getByLabel("Height (mm)", { exact: true })).toHaveValue(String(h));
    await expect(controls.getByLabel("Shape", { exact: true })).toHaveValue("rect");
    await expect(page.getByText(/Illustrative synthetic labels only/)).toBeVisible();
    await expect(
      page.getByTestId("dimensions-preview").getByRole("button", { name: /print|export|queue|download/i })
    ).toHaveCount(0);
  }
  await page
    .locator("nav")
    .getByRole("button", { name: /Print Queue/ })
    .click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});
