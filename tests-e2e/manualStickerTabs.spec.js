import { test, expect } from "@playwright/test";

test("rack and other sticker tabs reuse the safe manual label workflow", async ({ page }) => {
  await page.goto("/");
  await page.getByText("CAM-FX3-01").first().waitFor();
  await page.getByRole("button", { name: "Designer" }).first().click();
  await page.getByRole("button", { name: "Rack & Shelf" }).click();
  const form = page.getByTestId("manual-label-form");
  await expect(form).toBeVisible();
  await form.getByLabel("Sticker type").selectOption("rack");
  await expect(form.getByLabel("Corner word (optional)")).toHaveValue("RACK");
  await expect(form.getByLabel("Code", { exact: true })).toHaveValue("");
  await form.getByLabel("Label text").fill("CAMERA RACK A");
  await form.getByLabel("Code", { exact: true }).fill("LOC-RACK-A");
  await expect(form.getByTestId("manual-preset-guidance")).toContainText("LOC-RACK-A");
  await page.getByRole("button", { name: /Other stickers/i }).click();
  await form.getByLabel("Sticker type").selectOption("repair");
  await expect(form.getByLabel("Corner word (optional)")).toHaveValue("REPAIR");
  await page.getByRole("button", { name: "Products", exact: true }).click();
  await expect(form).toHaveCount(0);
});
