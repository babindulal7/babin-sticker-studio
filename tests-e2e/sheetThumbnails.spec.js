import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// ST-C05: a job of several sheets shows every sheet as a small thumbnail with its label count. Clicking one shows
// that sheet in the preview; a one-sheet job shows none.
test("print preview shows a thumbnail per sheet and jumps to the one clicked", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const item = { id: "demo-1", sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" };
  await page.addInitScript(
    (seed) => {
      localStorage.setItem("babin_sticker_queue", JSON.stringify(seed));
    },
    [{ item, templateId: "t3", qty: 120 }]
  );
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await nav(page, /Print Queue/).click();

  const thumbs = page.getByTestId("sheet-thumbnails");
  await expect(thumbs).toBeVisible();
  const buttons = thumbs.getByRole("button");
  const count = await buttons.count();
  expect(count).toBeGreaterThan(1);
  await expect(page.getByText(`Page 1 of ${count}`)).toBeVisible();
  await expect(buttons.first()).toHaveAttribute("aria-current", "page");

  await thumbs.getByRole("button", { name: /^Page 2, \d+ labels?$/ }).click();
  await expect(page.getByText(`Page 2 of ${count}`)).toBeVisible();
  await expect(buttons.nth(1)).toHaveAttribute("aria-current", "page");
  await expect(buttons.first()).not.toHaveAttribute("aria-current", "page");
  expect(errors).toEqual([]);
});
