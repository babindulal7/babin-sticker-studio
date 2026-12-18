// Free Design undo: a text drag on the canvas is one undo step. The drag is recorded when the pointer comes up, from the
// position it started at, so one Ctrl+Z puts the text back where it was, and each redo brings back one step.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });
const inspector = (page) => page.getByRole("complementary", { name: "Contextual properties" });
const field = (page, label) => inspector(page).getByLabel(label, { exact: true });
const layerRows = (page) => page.locator(".fd-layer-row");
const overlay = (page) => page.getByTestId("free-design-artboard").locator("svg.fd-overlay-svg");

async function openFreeDesignAndAddText(page) {
  await page.goto("/");
  await expect(nav(page, /Designer/)).toBeVisible();
  await nav(page, /Designer/).click();
  await page.getByTestId("designer-tab-free").click();
  await expect(page.getByTestId("free-designer-workspace")).toBeVisible();
  await page.locator(".fd-tool-grid").getByRole("button", { name: "Text", exact: true }).click();
  await expect(layerRows(page)).toHaveCount(1);
  await expect(field(page, "X (mm)")).not.toHaveValue("");
}

// The selected layer's position and size, as the inspector shows them.
async function readLayer(page) {
  const num = async (label) => Number(await field(page, label).inputValue());
  return { x: await num("X (mm)"), y: await num("Y (mm)"), w: await num("W (mm)"), h: await num("H (mm)") };
}

// A screen point at a position in mm, mapped the way the canvas maps pointer positions to mm.
async function screenPoint(page, xMm, yMm) {
  const canvas = overlay(page);
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const [, , widthMm, heightMm] = (await canvas.getAttribute("viewBox")).split(" ").map(Number);
  return { x: box.x + (xMm / widthMm) * box.width, y: box.y + (yMm / heightMm) * box.height };
}

// Drags the layer by dx and dy mm, starting from its centre.
async function dragLayerBy(page, layer, dxMm, dyMm) {
  const cx = layer.x + layer.w / 2;
  const cy = layer.y + layer.h / 2;
  const from = await screenPoint(page, cx, cy);
  const to = await screenPoint(page, cx + dxMm, cy + dyMm);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

test("undo puts a dragged text back, a second undo removes it, and redo re-applies the drag", async ({ page }) => {
  await openFreeDesignAndAddText(page);
  const before = await readLayer(page);

  // 10 mm left and 10 mm down. The text stays inside the 2 mm safe margin the whole way: a drag past the margin shows
  // the preflight bar part way through, which pushes the canvas down under the pointer and shortens the drag.
  await dragLayerBy(page, before, -10, 10);
  await expect(field(page, "X (mm)")).not.toHaveValue(String(before.x));
  const moved = await readLayer(page);
  expect(Math.abs(moved.x - before.x + 10), "X moved about 10 mm left").toBeLessThanOrEqual(1);
  expect(Math.abs(moved.y - before.y - 10), "Y moved about 10 mm down").toBeLessThanOrEqual(1);

  // One undo returns the pre-drag position. The text is still there.
  await page.keyboard.press("Control+z");
  await expect(layerRows(page)).toHaveCount(1);
  await expect(field(page, "X (mm)")).toHaveValue(String(before.x));
  await expect(field(page, "Y (mm)")).toHaveValue(String(before.y));

  // A second undo removes the text add.
  await page.keyboard.press("Control+z");
  await expect(layerRows(page)).toHaveCount(0);

  // The history holds two steps again: the text add, then the drag. The first redo brings the text back where it
  // was, and the second redo re-applies the drag.
  await page.keyboard.press("Control+Shift+Z");
  await expect(layerRows(page)).toHaveCount(1);
  await expect(field(page, "X (mm)")).toHaveValue(String(before.x));
  await expect(field(page, "Y (mm)")).toHaveValue(String(before.y));
  await page.keyboard.press("Control+Shift+Z");
  await expect(field(page, "X (mm)")).toHaveValue(String(moved.x));
  await expect(field(page, "Y (mm)")).toHaveValue(String(moved.y));
});
