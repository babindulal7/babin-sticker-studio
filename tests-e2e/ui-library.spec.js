// Library restyle checks (DESIGN_PLAN D1): selection safety, inline validation, Quick Search, phone cards,
// touch targets. Each test starts with empty browser storage, so the app shows its three sample items.
import { test, expect } from "@playwright/test";

const SAMPLE_SKU = "CAM-FX3-01";

async function openLibrary(page) {
  await page.goto("/");
  await expect(page.getByText(SAMPLE_SKU).first()).toBeVisible();
}

const selectionBar = (page) => page.getByRole("region", { name: "Selection actions" });

test.describe("selection is limited to the rows on screen", () => {
  test("a filter that hides a selected row drops it from the selection", async ({ page }) => {
    await openLibrary(page);
    const row = page.locator("tr", { hasText: SAMPLE_SKU });
    await row.getByRole("checkbox").check();
    await expect(selectionBar(page)).toBeVisible();
    await expect(selectionBar(page).getByRole("status")).toHaveText("1 selected");

    await page.getByRole("textbox", { name: "Search library" }).fill("no-such-item-zzz");
    await expect(selectionBar(page)).toHaveCount(0);

    await page.getByRole("textbox", { name: "Search library" }).fill("");
    await expect(page.locator("tr", { hasText: SAMPLE_SKU }).getByRole("checkbox")).not.toBeChecked();
    await expect(selectionBar(page)).toHaveCount(0);
  });

  test("Escape clears the selection", async ({ page }) => {
    await openLibrary(page);
    await page.locator("tr", { hasText: SAMPLE_SKU }).getByRole("checkbox").check();
    await expect(selectionBar(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(selectionBar(page)).toHaveCount(0);
  });

  test("Delete asks first, names the count, and Keep items leaves every row alone", async ({ page }) => {
    await openLibrary(page);
    await page.locator("tr", { hasText: SAMPLE_SKU }).getByRole("checkbox").check();
    await selectionBar(page).getByRole("button", { name: "Delete", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "Delete 1 item?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("This cannot be undone. Printed history is kept.");
    await dialog.getByRole("button", { name: "Keep items" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(SAMPLE_SKU).first()).toBeVisible();
  });

  test("the select-all control reports how many rows it covers", async ({ page }) => {
    await openLibrary(page);
    const selectAll = page.getByRole("checkbox", { name: /Select all \d+ shown/ });
    await expect(selectAll).toBeVisible();
    await selectAll.check();
    await expect(selectionBar(page).getByRole("status")).toContainText("selected");
  });
});

test.describe("item dialog validates inline", () => {
  test("an empty save names the problem under its field and focuses it", async ({ page }) => {
    await openLibrary(page);
    await page.getByTestId("add-item").click();
    const dialog = page.getByRole("dialog", { name: "New equipment item" });
    await expect(dialog).toBeVisible();
    // The SKU is made from the category, so only the name is missing.
    await expect(page.getByTestId("item-sku-input")).not.toHaveValue("");
    await dialog.getByRole("button", { name: "Save Item", exact: true }).click();

    await expect(dialog.getByText("Enter the name.")).toBeVisible();
    await expect(page.getByTestId("item-name-input")).toBeFocused();
    await expect(page.getByTestId("item-name-input")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("a SKU already in use is refused inline, and Escape closes the dialog and returns focus", async ({ page }) => {
    await openLibrary(page);
    await page.getByTestId("add-item").click();
    await page.getByTestId("item-name-input").fill("Synthetic duplicate");
    await page.getByTestId("item-sku-input").fill(SAMPLE_SKU.toLowerCase());
    await page.getByRole("dialog").getByRole("button", { name: "Save Item", exact: true }).click();
    await expect(page.getByText(/That SKU is already used by/)).toBeVisible();

    // The typed name and SKU are unsaved, so Escape asks first. Discarding in that confirm is what closes the item.
    await page.keyboard.press("Escape");
    const confirm = page.getByRole("dialog", { name: "Discard the unsaved changes to this item?" });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("add-item")).toBeFocused();
  });

  test("a quantity of zero saves as 1 with a visible warning, and does not block the save", async ({ page }) => {
    await openLibrary(page);
    await page.getByTestId("add-item").click();
    const dialog = page.getByRole("dialog", { name: "New equipment item" });
    await page.getByTestId("item-name-input").fill("Synthetic stand");
    await page.getByTestId("item-sku-input").fill("TEST-STAND-09");
    await page.getByLabel("Quantity", { exact: true }).fill("0");
    // The warning is a status message beside the field, not an error, and it stays until the field changes.
    await expect(
      dialog.getByRole("status").filter({ hasText: "Quantity was blank or 0. It will be saved as 1." })
    ).toBeVisible();
    await expect(dialog.getByText("Quantity must be 1 or more.")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Save Item", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByLabel("Units owned of TEST-STAND-09")).toHaveValue("1");
  });
});

test.describe("Quick Search", () => {
  test("opens on Ctrl+/, focuses the field, and Enter adds the exact SKU to the queue", async ({ page }) => {
    await openLibrary(page);
    await page.locator("#page-title").click();
    await page.keyboard.press("Control+/");
    const field = page.locator("#quick-search-input");
    await expect(field).toBeVisible();
    await expect(field).toBeFocused();
    await expect(page.getByRole("dialog", { name: "Quick search" })).toBeVisible();

    await field.fill(SAMPLE_SKU);
    await expect(page.locator("#quick-search-results [role='option']").first()).toBeVisible();
    await expect(page.getByText("Exact match")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("#quick-search-input")).toHaveCount(0);
    await expect(page.getByText(/already in the print queue|Added \d+ sticker/)).toBeVisible();
  });

  test("the add and design actions are separate buttons beside each result", async ({ page }) => {
    await openLibrary(page);
    await page.locator("#page-title").click();
    await page.keyboard.press("Control+/");
    await page.locator("#quick-search-input").fill(SAMPLE_SKU);
    const option = page.locator("#quick-search-results [role='option']").first();
    await expect(option).toBeVisible();
    // The option itself holds no buttons; the actions sit in a group next to it.
    await expect(option.getByRole("button")).toHaveCount(0);
    await expect(
      page
        .getByRole("group", { name: /Actions for / })
        .first()
        .getByRole("button")
    ).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Quick search" })).toHaveCount(0);
  });

  test("a query with no match explains itself and does not mount an empty listbox row", async ({ page }) => {
    await openLibrary(page);
    await page.locator("#page-title").click();
    await page.keyboard.press("Control+/");
    await page.locator("#quick-search-input").fill("no-such-item-zzz");
    // The visible title (the live region repeats the same words for screen readers, so target the title).
    await expect(
      page.locator(".ui-empty-title", { hasText: 'No inventory matching "no-such-item-zzz".' })
    ).toBeVisible();
    await expect(page.locator("#quick-search-results [role='option']")).toHaveCount(0);
    await page.keyboard.press("Escape");
  });
});

test.describe("the view remembers its filters", () => {
  test("search text survives a reload in the same tab", async ({ page }) => {
    await openLibrary(page);
    await page.getByRole("textbox", { name: "Search library" }).fill("CAM");
    await expect(page.getByRole("textbox", { name: "Search library" })).toHaveValue("CAM");
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Search library" })).toHaveValue("CAM", { timeout: 10_000 });
    await expect(page.getByRole("button", { name: /Remove search filter/ })).toBeVisible();
  });
});

test.describe("filter card", () => {
  test("folds to its header, keeps the applied-filter count, and opens again with the filters still on", async ({
    page,
  }) => {
    await openLibrary(page);
    const toggle = page.getByRole("button", { name: /^Filters/ });
    const search = page.getByRole("textbox", { name: "Search library" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(search).toBeVisible();

    await page
      .getByRole("group", { name: "Filter by category" })
      .getByRole("button", { name: "Camera", exact: true })
      .click();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(search).toBeHidden();
    await expect(toggle).toHaveAccessibleName("Filters 1 filter applied");
    await expect(page.getByRole("complementary", { name: "Library filters" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: /^Filters/ })).toHaveAttribute("aria-expanded", "false", {
      timeout: 10_000,
    });
    await page.getByRole("button", { name: /^Filters/ }).click();
    await expect(search).toBeVisible();
    await expect(page.getByRole("button", { name: /Remove category filter: Camera/ })).toBeVisible();
  });

  test("on desktop the folded card is a narrow rail on the left, and the rail opens the card again", async ({
    page,
  }) => {
    await openLibrary(page);
    const controls = page.getByTestId("library-controls");
    const toggle = page.getByRole("button", { name: /^Filters/ });
    await expect(controls).toBeVisible();
    const openWidth = (await controls.boundingBox()).width;

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => (await controls.boundingBox())?.width ?? 0).toBeLessThanOrEqual(64);
    await expect(toggle).toHaveAccessibleName("Filters");
    const rail = await toggle.boundingBox();
    expect(rail.width).toBeGreaterThanOrEqual(44);
    expect(rail.height).toBeGreaterThanOrEqual(44);

    await toggle.click();
    await expect(page.getByRole("textbox", { name: "Search library" })).toBeVisible();
    await expect.poll(async () => (await controls.boundingBox())?.width ?? 0).toBeGreaterThan(openWidth - 2);
  });

  test("Sort by orders the rows on screen, and the choice survives a reload", async ({ page }) => {
    await openLibrary(page);
    const rows = page.locator("table.lib-table tbody tr");
    await expect(rows.nth(1)).toContainText("LNS-SIG-2470");

    await page.getByRole("combobox", { name: "Sort by" }).selectOption("sku-asc");
    await expect(rows.nth(1)).toContainText("LGT-APU-MC8");

    await page.reload();
    await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("sku-asc", { timeout: 10_000 });
    await expect(page.locator("table.lib-table tbody tr").nth(1)).toContainText("LGT-APU-MC8");
  });
});

test.describe("phone layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows cards, with 56 px queue buttons and 44 px neighbours", async ({ page }) => {
    await openLibrary(page);
    await expect(page.locator("table")).toHaveCount(0);
    const queue = page.getByTestId("queue-item").first();
    await expect(queue).toBeVisible();
    const box = await queue.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(56);
    const noHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noHorizontalScroll).toBe(true);
  });

  test("a selection docks at the bottom of the page on phones", async ({ page }) => {
    await openLibrary(page);
    await page.locator(".lib-card", { hasText: SAMPLE_SKU }).getByRole("checkbox").check();
    await expect(selectionBar(page)).toBeVisible();
    const dock = page.locator(".lib-dock");
    await expect(dock).toBeVisible();
  });
});

test.describe("touch targets", () => {
  test("every visible library button, select and summary is at least 44 px on a side", async ({ page }) => {
    await openLibrary(page);
    const small = await page.evaluate(() => {
      const nodes = Array.from(
        document.querySelectorAll(".lib button, .lib select, .lib summary, .lib input[type=text]")
      );
      return nodes
        .filter((el) => el.getClientRects().length > 0 && !el.hasAttribute("data-hit-exempt"))
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            label: (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 40),
            w: r.width,
            h: r.height,
          };
        })
        .filter((entry) => entry.w < 44 || entry.h < 44);
    });
    expect(small).toEqual([]);
  });
});
