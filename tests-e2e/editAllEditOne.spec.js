import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// ST-C04: the colour for all labels reaches every line not changed one by one; "Edit this label" changes one line
// only, shows it as Edited and can be reset. Identity (SKU) never changes.
test("print queue edits all labels or one label, and resets edits", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const line = (sku, name) => ({
    item: { id: sku, sku, name, category: "Camera" },
    templateId: "t3",
    qty: 1,
    sequenceConfig: { enabled: false },
    options: { theme: "light", codeType: "qr" },
  });
  await page.addInitScript(
    (seed) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem("babin_sticker_queue", JSON.stringify(seed));
        sessionStorage.setItem("seeded", "1");
      }
    },
    [line("CAM-FX3-01", "Sony FX3 Camera"), line("LEN-2470-01", "Sony 24-70 Lens")]
  );
  await page.goto("/");
  await nav(page, /Print Queue/).click();

  const preview = page.getByTestId("print-preview");
  const label = (sku) => preview.locator(`[data-sku="${sku}"]`).first();
  await expect(label("CAM-FX3-01")).toHaveAttribute("data-theme", "light");

  await page.getByLabel("Colour for all labels").selectOption("dark");
  await expect(label("CAM-FX3-01")).toHaveAttribute("data-theme", "dark");
  await expect(label("LEN-2470-01")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: /^Edit this label: Sony FX3 Camera/ }).click();
  await page.getByLabel("Colour of this label").selectOption("warning");
  await expect(label("CAM-FX3-01")).toHaveAttribute("data-theme", "warning");
  await expect(label("LEN-2470-01")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByTestId("queue-line-edited")).toHaveCount(1);
  await expect(page.getByTestId("edited-lines-summary")).toContainText("1 line has its own style.");

  // The edit is kept with the queue.
  await page.reload();
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("queue-line-edited")).toHaveCount(1);
  await expect(label("CAM-FX3-01")).toHaveAttribute("data-theme", "warning");

  await page.getByRole("button", { name: "Reset all edits" }).click();
  await expect(page.getByTestId("queue-line-edited")).toHaveCount(0);
  await expect(label("CAM-FX3-01")).toHaveAttribute("data-theme", "light");
  expect(errors).toEqual([]);
});
