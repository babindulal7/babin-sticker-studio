// Category looks from the Library: the queue buttons, the Sizes window, Quick Search and a spreadsheet import.
import { test, expect } from "@playwright/test";
import { DEFAULT_LAYOUT_DRAFT } from "../src/utils/layoutDraft.js";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });
const ITEMS = [
  { id: "cam-1", sku: "CAM-001", name: "Camera One", category: "Camera", quantity: 1 },
  { id: "cam-2", sku: "CAM-002", name: "Camera Two", category: "Camera", quantity: 3 },
  { id: "lns-1", sku: "LNS-001", name: "Lens One", category: "Lens", quantity: 1 },
];
const look = (theme, sizes, more = {}) => ({
  sizes,
  options: { theme, codeType: "qr", logoPlacement: "left", fontScale: "standard", ...more },
});
const BLACK = { version: 1, looks: { Camera: look("dark", ["tcr"]) } };

async function openApp(page, { items = ITEMS, looks = null, designs = null } = {}) {
  await page.addInitScript(
    ([list, saved, own]) => {
      if (localStorage.getItem("babin_sticker_items")) return;
      localStorage.setItem("babin_sticker_items", JSON.stringify(list));
      if (saved) localStorage.setItem("babin_category_designs_v1", JSON.stringify(saved));
      if (own) localStorage.setItem("babin_product_designs_v1", JSON.stringify(own));
    },
    [items, looks, designs]
  );
  await page.goto("/");
  await expect(page.getByText(items[0].sku).first()).toBeVisible();
}

const addOne = (page, name) => page.getByRole("button", { name: `Add ${name} to print queue`, exact: true });
const selectAll = (page) => page.getByRole("checkbox", { name: /Select all/ });
const addSelected = (page) => page.getByRole("button", { name: "Add to Print Queue", exact: true });
const lines = (page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("babin_sticker_queue") || "[]").map((e) => [
      e.item.sku,
      e.templateId,
      e.options.theme,
      e.qty,
    ])
  );

test("a look set in the Designer is what the Library queues, and the Designer finds it already queued", async ({
  page,
}) => {
  await openApp(page);
  await selectAll(page).check();
  await page.getByRole("button", { name: "Design 3 selected", exact: true }).click();
  await page.getByRole("radio", { name: "Black", exact: true }).click();
  await page.getByRole("button", { name: /Round ·/ }).click();
  await page.getByRole("button", { name: "Use this look for new Camera stickers" }).click();
  await expect(page.getByTestId("category-look")).toContainText("here and from the Library");

  await nav(page, /Library/).click();
  const sizes = page.getByRole("group", { name: "Sticker sizes for CAM-002" });
  await expect(sizes.locator('[aria-pressed="true"]')).toHaveCount(1);
  await expect(sizes.getByRole("button", { name: /^Round/ })).toHaveAttribute("aria-pressed", "true");
  await selectAll(page).check();
  await addSelected(page).click();
  await expect
    .poll(() => lines(page))
    .toEqual([
      ["CAM-001", "tcr", "dark", 1],
      ["CAM-002", "tcr", "dark", 3],
      ["LNS-001", "t2x", "light", 1],
    ]);

  // Checked in the Designer again, Camera One is the line the Library already made.
  await nav(page, /Designer/).click();
  await page.getByRole("button", { name: /^Check and add all/ }).click();
  const card = page.getByTestId("batch-review-card").filter({ hasText: "CAM-001" });
  await expect(card.getByText("Already in the queue")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("print-queue-row")).toHaveCount(3);
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("a product's own design comes before the look, and a category with no look prints as before", async ({ page }) => {
  const row = (item, theme) => ({
    key: item.id,
    sku: item.sku,
    draft: { ...look(theme, ["t2x"]), quantity: 1, numbered: false, smart: false },
  });
  await openApp(page, {
    looks: BLACK,
    designs: { version: 1, rows: [row(ITEMS[0], "warning"), row(ITEMS[2], "warning")] },
  });
  await selectAll(page).check();
  await addSelected(page).click();
  await expect
    .poll(() => lines(page))
    .toEqual([
      ["CAM-001", "t2x", "warning", 1],
      ["CAM-002", "tcr", "dark", 3],
      ["LNS-001", "t2x", "light", 1],
    ]);
});

test("a size chosen on the row wins over the look's, and starts from the sizes the row shows", async ({ page }) => {
  await openApp(page, { looks: BLACK });
  const sizes = page.getByRole("group", { name: "Sticker sizes for CAM-001" });
  await sizes.getByRole("button", { name: /^Studio Flagship/ }).click();
  await expect(sizes.locator('[aria-pressed="true"]')).toHaveCount(2);
  await sizes.getByRole("button", { name: /^Round/ }).click();
  await expect(sizes.locator('[aria-pressed="true"]')).toHaveCount(1);
  await addOne(page, "Camera One").click();
  await expect.poll(() => lines(page)).toEqual([["CAM-001", "t3", "dark", 1]]);
});

test("a look with two sizes queues both", async ({ page }) => {
  await openApp(page, { looks: { version: 1, looks: { Camera: look("dark", ["t3", "tcr"]) } } });
  await addOne(page, "Camera One").click();
  await expect
    .poll(() => lines(page))
    .toEqual([
      ["CAM-001", "t3", "dark", 1],
      ["CAM-001", "tcr", "dark", 1],
    ]);
});

test("the Sizes window starts from the look's size and queues the chosen sizes in the look", async ({ page }) => {
  await openApp(page, { looks: BLACK });
  await page.locator("tr", { hasText: "CAM-001" }).getByRole("button", { name: "Sizes", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator('[aria-pressed="true"], input[type="checkbox"]:checked')).toHaveCount(1);
  await dialog.getByRole("button", { name: "Queue 1 selected stickers", exact: true }).click();
  await expect.poll(() => lines(page)).toEqual([["CAM-001", "tcr", "dark", 1]]);
});

test("Quick Search shows and adds the look", async ({ page }) => {
  await openApp(page, { looks: BLACK });
  await page.locator("#page-title").click();
  await page.keyboard.press("Control+/");
  await page.locator("#quick-search-input").fill("CAM-001");
  await expect(page.getByText("Exact match")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect.poll(() => lines(page)).toEqual([["CAM-001", "tcr", "dark", 1]]);
});

test("an import with copies finds the line the Library made, and does not print it twice", async ({ page }) => {
  await openApp(page, { looks: BLACK });
  await addOne(page, "Camera One").click();
  await expect.poll(() => lines(page)).toEqual([["CAM-001", "tcr", "dark", 1]]);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page
    .getByLabel("Or paste rows from a spreadsheet")
    .fill("Item Name\tSKU\tCategory\tCopies\nCamera One\tCAM-001\tCamera\t1\nCamera Nine\tCAM-009\tCamera\t2\n");
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge/ }).click();
  await expect(page.getByText(/Added 2 label\(s\) to the print queue/)).toBeVisible();
  await expect
    .poll(() => lines(page))
    .toEqual([
      ["CAM-001", "tcr", "dark", 1],
      ["CAM-009", "tcr", "dark", 2],
    ]);
});

test("a name that does not fit a custom layout is refused by name, and the rest are added", async ({ page }) => {
  const long = "Extraordinarily Long Cinema Camera Package With Every Accessory ".repeat(3).trim();
  const layout = look("dark", ["t3"], { editableArtworkBySize: { t3: DEFAULT_LAYOUT_DRAFT } });
  await openApp(page, {
    items: [{ ...ITEMS[0], name: long }, { ...ITEMS[1], quantity: 1 }, ITEMS[2]],
    looks: { version: 1, looks: { Camera: layout } },
  });
  await selectAll(page).check();
  await addSelected(page).click();
  await expect(page.getByText(/Custom layout: some text does not fit.*Change it in the Designer/)).toBeVisible();
  await expect(page.getByText("Some selected rows were not added. Check them, then try again.")).toBeVisible();
  await expect.poll(async () => (await lines(page)).map((l) => l[0])).toEqual(["CAM-002", "LNS-001"]);
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("looks that cannot be read leave the Library as it was", async ({ page }) => {
  await openApp(page, { looks: { version: 99, looks: {} } });
  await addOne(page, "Camera One").click();
  await expect.poll(() => lines(page)).toEqual([["CAM-001", "t3", "light", 1]]);
});
