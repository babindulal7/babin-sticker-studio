// Ctrl+Z belongs to the open designer. In Free Design it undoes the free text and leaves the product colour alone; back on
// Products, Ctrl+Z undoes the product colour.
import { test, expect } from "@playwright/test";

const ITEMS = [
  { id: "cam-1", sku: "CAM-001", name: "Camera One", category: "Camera" },
  { id: "cam-2", sku: "CAM-002", name: "Camera Two", category: "Camera" },
  { id: "lns-1", sku: "LNS-001", name: "Lens One", category: "Lens" },
];

const colour = (page, name) => page.getByRole("radio", { name, exact: true });
const modeTabs = (page) => page.getByRole("group", { name: "Sticker designer tabs" });
const layerRows = (page) => page.locator(".fd-layer-row");

// Ticks every Library row and opens them together in the Designer, as designerQuick.spec.js does.
async function openBatch(page) {
  await page.addInitScript((list) => {
    if (localStorage.getItem("babin_sticker_items")) return;
    localStorage.setItem("babin_sticker_items", JSON.stringify(list));
  }, ITEMS);
  await page.goto("/");
  await expect(page.getByText(ITEMS[0].sku).first()).toBeVisible();
  await page.getByRole("checkbox", { name: /Select all/ }).check();
  await page.getByRole("button", { name: `Design ${ITEMS.length} selected`, exact: true }).click();
  await expect(page.getByTestId("designer-equipment-name")).toHaveText(ITEMS[0].name);
}

test("Ctrl+Z in Free Design undoes only the free text, and the product colour is undone on Products", async ({
  page,
}) => {
  await openBatch(page);
  await expect(colour(page, "White")).toHaveAttribute("aria-checked", "true");
  await colour(page, "Black").click();
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");

  // Free Design: add a text layer, then one Ctrl+Z while focus is on a toolbar button, not in a text field.
  await page.getByTestId("designer-tab-free").click();
  await expect(page.getByTestId("free-designer-workspace")).toBeVisible();
  await page.locator(".fd-tool-grid").getByRole("button", { name: "Text", exact: true }).click();
  await expect(layerRows(page)).toHaveCount(1);
  await page.keyboard.press("Control+z");
  // Soft, so the colour check below still runs and reports its own failure. The colour is not on screen in Free Design.
  await expect.soft(layerRows(page)).toHaveCount(0);

  await modeTabs(page).getByRole("button", { name: "Products", exact: true }).click();
  await expect(page.getByTestId("designer-workspace")).toBeVisible();
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");

  // On Products, one Ctrl+Z puts the colour back to White.
  await page.keyboard.press("Control+z");
  await expect(colour(page, "White")).toHaveAttribute("aria-checked", "true");
});
