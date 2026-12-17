// The Designer's Quick panel, the check before a batch is queued, category looks, and undo of the whole design.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });
const ITEMS = [
  { id: "cam-1", sku: "CAM-001", name: "Camera One", category: "Camera" },
  { id: "cam-2", sku: "CAM-002", name: "Camera Two", category: "Camera" },
  { id: "lns-1", sku: "LNS-001", name: "Lens One", category: "Lens" },
];

async function openApp(page, items = ITEMS) {
  await page.addInitScript((list) => {
    if (localStorage.getItem("babin_sticker_items")) return;
    localStorage.setItem("babin_sticker_items", JSON.stringify(list));
  }, items);
  await page.goto("/");
  await expect(page.getByText(items[0].sku).first()).toBeVisible();
}

// Ticks every Library row and opens them together in the Designer.
async function openBatch(page, items = ITEMS) {
  await openApp(page, items);
  await page.getByRole("checkbox", { name: /Select all/ }).check();
  await page.getByRole("button", { name: `Design ${items.length} selected`, exact: true }).click();
  await expect(page.getByTestId("designer-equipment-name")).toHaveText(items[0].name);
}

const colour = (page, name) => page.getByRole("radio", { name, exact: true });
const savedDesigns = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("babin_product_designs_v1") || '{"rows":[]}').rows);
const savedLooks = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("babin_category_designs_v1") || '{"looks":{}}').looks);
const queued = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_queue") || "[]"));

test("a batch with no saved designs is checked and queued in one go, in the look on screen", async ({ page }) => {
  await openBatch(page);
  await colour(page, "Black").click();
  await page.getByRole("button", { name: "Check and add all 3 products", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Check 3 products" });
  await expect(dialog.getByTestId("batch-review-card")).toHaveCount(3);
  await expect(dialog.getByText("On screen now")).toHaveCount(1);
  await expect(dialog.getByText("Same look as on screen")).toHaveCount(2);
  await dialog.getByRole("button", { name: /^Add 3 products \(3 labels\)$/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await queued(page)).map((e) => e.item.sku)).toEqual(ITEMS.map((i) => i.sku));
  expect((await queued(page)).every((e) => e.options.theme === "dark")).toBe(true);
  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("primary-print-button")).toContainText("Print 3 Stickers");
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("one look for all leaves the saved designs as they were", async ({ page }) => {
  await openBatch(page);
  // Camera Two gets its own yellow design.
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await expect(page.getByTestId("designer-equipment-name")).toHaveText("Camera Two");
  await colour(page, "Yellow").click();
  await expect.poll(async () => (await savedDesigns(page)).map((r) => r.key)).toEqual(["cam-2"]);
  await page.getByRole("button", { name: "Previous equipment record" }).click();
  await colour(page, "Black").click();
  await expect.poll(async () => (await savedDesigns(page)).length).toBe(2);
  const before = JSON.stringify(await savedDesigns(page));

  await page.getByRole("button", { name: /^Check and add all/ }).click();
  const dialog = page.getByRole("dialog", { name: "Check 3 products" });
  await expect(dialog.getByText("Its own design")).toHaveCount(1);
  await dialog.getByLabel(/Use the sizes and look on screen for all/).check();
  await expect(dialog.getByText("Its own design")).toHaveCount(0);
  await dialog.getByRole("button", { name: /^Add 3 products/ }).click();
  await expect.poll(async () => (await queued(page)).map((e) => e.options.theme)).toEqual(["dark", "dark", "dark"]);
  expect(JSON.stringify(await savedDesigns(page))).toBe(before);
});

test("the first product sets the look: stepping shows the others in it, each in its own suggested size", async ({
  page,
}) => {
  await openBatch(page);
  await colour(page, "Black").click();
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await expect(page.getByTestId("designer-equipment-name")).toHaveText("Lens One");
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: /Lens \/ monitor/ })).toHaveAttribute("aria-pressed", "true");
  // Looking at the others saved nothing for them.
  expect((await savedDesigns(page)).map((r) => r.key)).toEqual(["cam-1"]);

  // A change here is an exception: the rest keep the look of the first product.
  await colour(page, "Yellow").click();
  await page.getByRole("button", { name: /^Check and add all/ }).click();
  const dialog = page.getByRole("dialog", { name: "Check 3 products" });
  await expect(dialog.getByText("Same look as Camera One")).toHaveCount(1);
  await dialog.getByRole("button", { name: /^Add 3 products/ }).click();
  await expect
    .poll(async () => (await queued(page)).map((e) => [e.item.sku, e.options.theme, e.templateId]))
    .toEqual([
      ["CAM-001", "dark", "t3"],
      ["CAM-002", "dark", "t3"],
      ["LNS-001", "warning", "t2x"],
    ]);
});

test("Edit opens the sticker that was shown, and the other products keep theirs", async ({ page }) => {
  await openBatch(page);
  await colour(page, "Black").click();
  await page.getByRole("button", { name: /Round ·/ }).click();
  await page.getByRole("button", { name: /^Check and add all/ }).click();
  const dialog = page.getByRole("dialog", { name: "Check 3 products" });
  await dialog.getByRole("button", { name: "Edit the sticker of Camera Two" }).click();
  await expect(page.getByTestId("designer-equipment-name")).toHaveText("Camera Two");
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: /Round ·/ })).toHaveAttribute("aria-pressed", "true");
  await colour(page, "White").click();
  await page.getByRole("button", { name: /^Check and add all/ }).click();
  await dialog.getByRole("button", { name: /^Add 3 products/ }).click();
  await expect
    .poll(async () => (await queued(page)).map((e) => [e.item.sku, e.options.theme, e.templateId]))
    .toEqual([
      ["CAM-001", "dark", "tcr"],
      ["CAM-002", "light", "tcr"],
      ["LNS-001", "dark", "tcr"],
    ]);
});

test("a product that cannot be queued is named, the rest are added, and Edit opens it", async ({ page }) => {
  await openBatch(page);
  // More copies than one batch line takes.
  const quantity = page.getByRole("textbox", { name: "Sticker quantity", exact: true });
  await quantity.fill("501");
  await quantity.press("Enter");
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await page.getByRole("button", { name: /^Check and add all/ }).click();
  const dialog = page.getByRole("dialog", { name: "Check 3 products" });
  await expect(dialog.getByText("Cannot be added")).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: /^Add 2 of 3 products/ })).toBeEnabled();
  await dialog.getByRole("button", { name: "Edit the sticker of Camera One" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("designer-equipment-name")).toHaveText("Camera One");
  await expect(quantity).toHaveValue("501");
});

test("a long name that is cut short is pointed out before anything is queued", async ({ page }) => {
  const long = "Extraordinarily Long Cinema Camera Package With Every Accessory Included ".repeat(3).trim();
  await openBatch(page, [ITEMS[0], { ...ITEMS[1], name: long }]);
  await page.getByRole("button", { name: /^Check and add all/ }).click();
  const dialog = page.getByRole("dialog", { name: "Check 2 products" });
  await expect(dialog.getByText("Text cut short")).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: /^Add 2 products/ })).toBeEnabled();
  expect(await queued(page)).toEqual([]);
});

test("what is cut short follows the design shown, also while the list is filtered", async ({ page }) => {
  const long = "Extraordinarily Long Cinema Camera Package With Every Accessory Included ".repeat(3).trim();
  await openBatch(page, [ITEMS[0], { ...ITEMS[1], name: long }, ITEMS[2]]);
  await page.getByRole("button", { name: /^Check and add all/ }).click();
  const dialog = page.getByRole("dialog", { name: "Check 3 products" });
  await expect(dialog.getByText("Text cut short")).toHaveCount(1);
  await dialog.getByLabel("Show only the ones that need attention").check();
  await expect(dialog.getByRole("button", { name: /^Edit the sticker of/ })).toHaveCount(1);
  await expect(dialog.getByText("1 product needs attention.")).toBeVisible();
  await dialog.getByLabel("Show only the ones that need attention").uncheck();
  await expect(dialog.getByRole("button", { name: /^Edit the sticker of/ })).toHaveCount(3);
  await expect(dialog.getByText("Text cut short")).toHaveCount(1);
});

test("a category look is used for the next product of that category, and survives a restart", async ({ page }) => {
  await openBatch(page);
  await colour(page, "Black").click();
  await page.getByRole("button", { name: "Use this look for new Camera stickers" }).click();
  await expect(page.getByTestId("category-look")).toContainText("New Camera stickers in the Designer start with this");
  await expect.poll(async () => (await savedLooks(page)).Camera?.options.theme).toBe("dark");

  // The lens keeps the ordinary start. Back to white first, so the colour is not just carried over.
  await colour(page, "White").click();
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await expect(page.getByTestId("designer-equipment-name")).toHaveText("Camera Two");
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await expect(page.getByRole("button", { name: "Use this look for new Lens stickers" })).toBeVisible();

  await page.reload();
  await nav(page, /Designer/).click();
  await expect.poll(async () => Object.keys(await savedLooks(page))).toEqual(["Camera"]);
});

test("looks that cannot be read stay off and are not written over", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("babin_category_designs_v1", '{"version":99,"looks":{}}'));
  await openBatch(page);
  await expect(page.getByText("Saved category looks could not be read, so they are off for now.")).toBeVisible();
  await colour(page, "Black").click();
  await expect.poll(async () => (await savedDesigns(page)).length).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem("babin_category_designs_v1"))).toBe(
    '{"version":99,"looks":{}}'
  );
});

test("looks that cannot be read do not stop a backup, and can be cleared", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded"))
      localStorage.setItem("babin_category_designs_v1", '{"version":99,"looks":{}}');
    sessionStorage.setItem("seeded", "1");
  });
  await openBatch(page);
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await page.getByRole("tab", { name: "Backup", exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export Backup" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/babin-rentals-backup/);
  await expect(page.getByText(/the saved category looks could not be read, so they were left out/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();

  await page.getByRole("button", { name: "Start again with no looks" }).click();
  await page.getByRole("button", { name: "Remove the saved looks" }).click();
  await expect(page.getByRole("button", { name: "Use this look for new Camera stickers" })).toBeVisible();
  await expect.poll(async () => savedLooks(page)).toEqual({});
});

for (const [mode, button, confirm] of [
  ["Replace", "Replace All Current Data", true],
  ["Merge", "Safe Merge with Current Data", false],
]) {
  test(`${mode} brings category looks back from a backup file`, async ({ page }) => {
    await openBatch(page);
    await colour(page, "Black").click();
    await page.getByRole("button", { name: "Use this look for new Camera stickers" }).click();
    await expect.poll(async () => Object.keys(await savedLooks(page))).toEqual(["Camera"]);
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    await page.getByRole("tab", { name: "Backup", exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export Backup" }).click(),
    ]);
    const file = await download.path();
    const settings = page.getByRole("dialog", { name: "App & Sticker Settings" });
    await settings.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Stop using a look for new Camera stickers" }).click();
    await expect.poll(async () => savedLooks(page)).toEqual({});

    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    await page.getByRole("tab", { name: "Backup", exact: true }).click();
    await page.getByLabel("Backup file (.json)").setInputFiles(file);
    await page.getByRole("button", { name: button }).click();
    if (confirm) {
      await page.getByRole("checkbox", { name: /safety snapshot stays on this computer/ }).check();
      await page.getByRole("button", { name: "Replace all data", exact: true }).click();
    }
    await expect.poll(async () => (await savedLooks(page)).Camera?.options.theme).toBe("dark");
  });
}

test("undo and redo cover the design, by button and by key, and never cross products", async ({ page }) => {
  await openBatch(page);
  const undo = page.getByTestId("designer-toolbar").getByRole("button", { name: "Undo" });
  const redo = page.getByTestId("designer-toolbar").getByRole("button", { name: "Redo" });
  await expect(undo).toBeDisabled();
  await colour(page, "Black").click();
  await page.getByRole("button", { name: /Round ·/ }).click();
  await undo.click();
  await expect(page.getByRole("button", { name: /Round ·/ })).toHaveAttribute("aria-pressed", "false");
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");
  await page.locator("#page-title").click();
  await page.keyboard.press("Control+z");
  await expect(colour(page, "White")).toHaveAttribute("aria-checked", "true");
  await expect(undo).toBeDisabled();
  await page.keyboard.press("Control+Shift+Z");
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");
  await redo.click();
  await expect(page.getByRole("button", { name: /Round ·/ })).toHaveAttribute("aria-pressed", "true");

  // Another product starts with nothing to undo.
  await page.getByRole("button", { name: "Next equipment record" }).click();
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
});

test("Ctrl+Z in a text field edits the text and leaves the design alone", async ({ page }) => {
  await openBatch(page);
  await colour(page, "Black").click();
  const search = page.getByLabel("Search selected products");
  await search.pressSequentially("cam");
  await search.press("Control+z");
  await expect(colour(page, "Black")).toHaveAttribute("aria-checked", "true");
});

test("Ctrl+Z works right after a choice in a dropdown", async ({ page }) => {
  await openBatch(page);
  const code = page.getByLabel("Code type", { exact: true });
  await code.selectOption("barcode");
  await code.press("Control+z");
  await expect(code).toHaveValue("qr");
});

test("Quick and Advanced keep their place, and the choice lasts for the session", async ({ page }) => {
  await openBatch(page);
  await expect(page.getByTestId("designer-quick")).toBeVisible();
  await expect(page.getByTestId("designer-advanced")).toBeHidden();
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await page.getByLabel("New style name").fill("Half typed");
  await page.getByRole("button", { name: "Quick", exact: true }).click();
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await expect(page.getByLabel("New style name")).toHaveValue("Half typed");
  await nav(page, /Library/).click();
  await nav(page, /Designer/).click();
  await expect(page.getByTestId("designer-advanced")).toBeVisible();
});

test("a batch of 200 products is checked in full before it can be added", async ({ page }) => {
  test.setTimeout(120_000);
  const many = Array.from({ length: 200 }, (_, i) => ({
    id: `n-${i}`,
    sku: `CAM-${String(i).padStart(3, "0")}`,
    name: `Camera ${i}`,
    category: "Camera",
  }));
  await openBatch(page, many);
  await page.getByRole("button", { name: "Check and add all 200 products", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Check 200 products" });
  const add = dialog.getByRole("button", { name: /^Add 200 products \(200 labels\)$/ });
  await expect(add).toBeEnabled({ timeout: 60_000 });
  await expect(dialog.getByTestId("batch-review-card")).toHaveCount(200);
  await add.click();
  await expect.poll(async () => (await queued(page)).length).toBe(200);
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]) {
  test(`the batch button, toolbar and check screen fit ${size.width} x ${size.height}`, async ({ page }) => {
    await openBatch(page);
    await page.setViewportSize(size);
    const check = page.getByRole("button", { name: "Check and add all 3 products", exact: true });
    await expect(check).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("designer-toolbar")).toBeInViewport({ ratio: 1 });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await wide()).toBeLessThanOrEqual(0);
    // No button label runs past its border.
    const cut = await page
      .getByTestId("designer-quick")
      .locator("button")
      .evaluateAll((buttons) => buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
    expect(cut).toEqual([]);
    await check.click();
    const dialog = page.getByRole("dialog", { name: "Check 3 products" });
    await expect(dialog.getByRole("button", { name: /^Add 3 products/ })).toBeInViewport({ ratio: 1 });
    // No sticker runs out of its card.
    const spill = await dialog.getByTestId("batch-review-card").evaluateAll((cards) =>
      cards.map((card) => {
        const box = card.getBoundingClientRect();
        return Math.max(
          ...[...card.querySelectorAll(".dsg-review-sticker")].map((s) => s.getBoundingClientRect().right - box.right)
        );
      })
    );
    for (const px of spill) expect(px).toBeLessThanOrEqual(0);
    expect(await wide()).toBeLessThanOrEqual(0);
  });
}
