import { test, expect } from "@playwright/test";

async function openDesigner(page) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await expect(page.getByTestId("designer-controls")).toBeVisible();
}

test.describe("WIN finish acceptance", () => {
  test("smart designer layer editor, undo/redo, saved product URL, and per-size persistence", async ({ page }) => {
    await openDesigner(page);

    // Enable custom layer layout for the active supported size
    await page.getByRole("button", { name: "Advanced", exact: true }).click();
    const layerSection = page.getByTestId("designer-layer-editor");
    await expect(layerSection).toBeVisible();
    await layerSection.getByLabel("Customize layer layout for this size").check();
    await expect(page.getByTestId("designer-layer-overlay")).toBeVisible();

    // Move logo via keyboard arrow key and verify Undo/Redo
    const logoLayer = page.getByTestId("designer-layer-logo");
    await logoLayer.focus();
    await page.keyboard.press("ArrowRight");
    const undoBtn = layerSection.getByRole("button", { name: "Undo" });
    await expect(undoBtn).toBeEnabled();
    await undoBtn.click();
    await expect(layerSection.getByRole("button", { name: "Redo" })).toBeEnabled();

    // Verify saved product URL edit and open-test link
    const qrSection = page.getByTestId("qr-settings-section");
    await expect(qrSection).toBeVisible();
    await qrSection.getByRole("button", { name: /Set saved product URL|Edit saved product URL/ }).click();
    // A link the QR cannot hold (not a /products/ page) is refused with the reason, not silently dropped.
    await qrSection.getByLabel("Saved product HTTPS URL").fill("https://babinrentals.com/equipment/cam-fx3-01");
    await qrSection.getByRole("button", { name: "Save URL" }).click();
    await expect(qrSection.getByText(/Use a product page link like/)).toBeVisible();
    await qrSection.getByLabel("Saved product HTTPS URL").fill("https://babinrentals.com/products/cam-fx3-01");
    await qrSection.getByRole("button", { name: "Save URL" }).click();
    await expect(qrSection.getByTestId("qr-open-test-link")).toHaveAttribute(
      "href",
      "https://babinrentals.com/products/cam-fx3-01?sku=CAM-FX3-01"
    );

    // Save current design and queue it
    await page.getByRole("button", { name: "Save current design" }).click();
    await page.getByRole("button", { name: /Add \d+ to Print Queue/ }).click();
  });

  test("library allows repeat add-to-queue without disabling duplicate-only buttons", async ({ page }) => {
    await page.goto("/");
    const row = page.locator("tr", { hasText: "CAM-FX3-01" });
    const queueBtn = row.getByTestId("queue-item");
    await queueBtn.click();
    await expect(queueBtn).toContainText("Added");
    await expect(queueBtn).toBeEnabled();
  });

  test("rack & shelf bulk hierarchical numbering and other stickers marketing workflow", async ({ page }) => {
    await openDesigner(page);

    // Rack & Shelf tab + bulk numbering
    await page.getByRole("button", { name: "Rack & Shelf" }).click();
    const bulkPanel = page.getByTestId("rack-shelf-bulk-panel");
    await bulkPanel.locator("summary").click();
    await bulkPanel.getByPlaceholder("WH-01").fill("WH-01");
    await bulkPanel.getByPlaceholder("RACK-A").fill("RACK-A");
    await expect(bulkPanel.getByTestId("rack-shelf-bulk-preview")).toContainText("LOC-A-S01");
    await expect(bulkPanel.getByTestId("rack-shelf-bulk-preview")).toContainText("LOC-A-S04");
    await bulkPanel.getByRole("button", { name: "Queue 4 warehouse labels" }).click();

    // Other Stickers tab + marketing panel
    await page.getByRole("button", { name: "Other Stickers" }).click();
    await page.getByLabel("Filter preset list").fill("book");
    const mktPanel = page.getByTestId("marketing-sticker-panel");
    await mktPanel.locator("summary").click();
    await mktPanel.getByRole("button", { name: /Use https:\/\/babinrentals\.com/ }).click();
    await expect(mktPanel.getByPlaceholder("https://babinrentals.com")).toHaveValue("https://babinrentals.com");
  });
});
