// Browser smoke test of the main workflow: import -> design -> queue -> print preview.
// Each test starts with empty browser storage, so the app shows its three sample items.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

async function openApp(page) {
  await page.goto("/");
  // The Library is the start page and lists the sample items.
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
}

test("app loads and shows the Library", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await openApp(page);
  await expect(nav(page, /Library/)).toBeVisible();
  await expect(nav(page, /Designer/)).toBeVisible();
  await expect(nav(page, /Print Queue/)).toBeVisible();
  await expect(nav(page, /Import/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("import a CSV, design the item, queue it and see it on the Print page", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();

  const csv = "Item Name,SKU,Category\nE2E Import Light,E2E-IMP-01,Lighting\n";
  await page.getByTestId("inventory-file-input").setInputFiles({
    name: "e2e-import.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  });

  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();

  // Back on the Library with the new item.
  const row = page.locator("tr", { hasText: "E2E-IMP-01" });
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: /Design/ }).click();
  const addToQueue = page.getByRole("button", { name: /Add 1 to Print Queue/ });
  await expect(addToQueue).toBeVisible();
  await addToQueue.click();

  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
});

test("add an item by hand, queue it, and the queue survives a reload", async ({ page }) => {
  await openApp(page);

  await page.getByTestId("add-item").click();
  await page.getByTestId("item-name-input").fill("E2E Hand Added Stand");
  await page.getByTestId("item-sku-input").fill("E2E-HAND-01");
  await page.getByRole("button", { name: "Save Item" }).click();

  const row = page.locator("tr", { hasText: "E2E-HAND-01" });
  await expect(row).toBeVisible();
  await row.getByTestId("queue-item").click();

  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();

  // Saved data comes back after a reload (browser storage).
  await page.reload();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
  await nav(page, /Library/).click();
  await expect(page.locator("tr", { hasText: "E2E-HAND-01" })).toBeVisible();
});

test("preview a label catalog without modifying the library or print queue", async ({ page }) => {
  await openApp(page);
  await nav(page, /Import/).click();
  await page.getByText("Equipment & location label preview", { exact: true }).click();
  const data = { schema: "babin.label-catalog.v1", rows: [
    { id: "WH01", type: "warehouse", name: "Synthetic warehouse" },
    { id: "R01", type: "rack", name: "Synthetic rack", parent_id: "WH01" },
    { id: "E01", type: "equipment", name: "Synthetic camera", asset_tag: "E2E-ASSET-09", parent_id: "R01" }
  ] };
  await page.getByTestId("label-catalog-input").setInputFiles({ name: "catalog.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
  await expect(page.getByText("3 catalog labels · preview only")).toBeVisible();
  await expect(page.getByTestId("catalog-label-layout")).toContainText("LOC:WAREHOUSE:WH01");
  await page.getByLabel("Label type").selectOption("equipment");
  await expect(page.getByTestId("catalog-label-layout")).toContainText("E2E-ASSET-09");
  await expect(page.getByText("Parent: Synthetic rack")).toBeVisible();
  await expect(page.getByText("Existing asset tag — unchanged")).toBeVisible();
  await page.getByRole("button", { name: "Clear preview" }).click();
  await expect(page.getByTestId("catalog-label-layout")).toHaveCount(0);
  await nav(page, /Library/).click();
  await expect(page.locator("tr", { hasText: "E2E-ASSET-09" })).toHaveCount(0);
  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});
