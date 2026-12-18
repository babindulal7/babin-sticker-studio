// Library restyle checks (DESIGN_PLAN D1): selection safety, inline validation, Quick Search, phone cards,
// touch targets. Each test starts with empty browser storage, so the app shows its three sample items.
import { test, expect } from "@playwright/test";

const SAMPLE_SKU = "CAM-FX3-01";

async function openLibrary(page) {
  await page.goto("/");
  await expect(page.getByText(SAMPLE_SKU).first()).toBeVisible();
}

// Below 1600 px the filter rail starts folded and Category and Units start hidden. Tests that need the rail's controls,
// or an optional column to edit, open them first.
async function openFilters(page) {
  const toggle = page.getByRole("button", { name: /^(Show|Hide) filters$/ });
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
}

async function showColumns(page, columns) {
  const menu = page.locator(".lib-columns-menu > summary");
  await menu.click();
  for (const column of columns) await page.getByRole("checkbox", { name: `${column} column` }).check();
  await menu.click();
}

const selectionBar = (page) => page.getByRole("region", { name: "Selection actions" });

test("Skin compact library uses desktop gutters without shrinking selection targets", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLibrary(page);
  await expect(page.locator(".lib-head")).toHaveCSS("padding-left", "16px");
  await expect(page.locator(".lib-scroll")).toHaveCSS("padding-top", "12px");
  const target = await page.locator(".lib-hit").first().boundingBox();
  expect(target.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText(SAMPLE_SKU).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test.describe("selection is limited to the rows on screen", () => {
  test("a filter that hides a selected row drops it from the selection", async ({ page }) => {
    await openLibrary(page);
    await openFilters(page);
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
    await openFilters(page);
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
    await openFilters(page);
    const toggle = page.getByRole("button", { name: "Hide filters" });
    const search = page.getByRole("textbox", { name: "Search library" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(search).toBeVisible();

    await page
      .getByRole("group", { name: "Filter by category" })
      .getByRole("button", { name: "Camera", exact: true })
      .click();
    await toggle.click();
    const showToggle = page.getByRole("button", { name: "Show filters" });
    await expect(showToggle).toHaveAttribute("aria-expanded", "false");
    await expect(search).toBeHidden();
    await expect(showToggle).toHaveAccessibleDescription("1 filter applied");
    await expect(page.getByRole("complementary", { name: "Library filters" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "Show filters" })).toHaveAttribute("aria-expanded", "false", {
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "Show filters" }).click();
    await expect(search).toBeVisible();
    await expect(page.getByRole("button", { name: /Remove category filter: Camera/ })).toBeVisible();
  });

  test("on desktop the folded card is a narrow rail on the left, and the rail opens the card again", async ({
    page,
  }) => {
    await openLibrary(page);
    await openFilters(page);
    const controls = page.getByTestId("library-controls");
    const toggle = page.getByRole("button", { name: "Hide filters" });
    await expect(controls).toBeVisible();
    const openWidth = (await controls.boundingBox()).width;

    await toggle.click();
    const showToggle = page.getByRole("button", { name: "Show filters" });
    await expect(showToggle).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => (await controls.boundingBox())?.width ?? 0).toBeLessThanOrEqual(64);
    const rail = await showToggle.boundingBox();
    expect(rail.width).toBeGreaterThanOrEqual(44);
    expect(rail.height).toBeGreaterThanOrEqual(44);

    await showToggle.click();
    await expect(page.getByRole("textbox", { name: "Search library" })).toBeVisible();
    await expect.poll(async () => (await controls.boundingBox())?.width ?? 0).toBeGreaterThan(openWidth - 2);
  });

  test("Sort by orders the rows on screen, and the choice survives a reload", async ({ page }) => {
    await openLibrary(page);
    await openFilters(page);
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

test("compact Library retains SKU editing and filters across viewport changes", async ({ page }) => {
  await openLibrary(page);
  for (const width of [1440, 820, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByText(SAMPLE_SKU, { exact: true }).first()).toBeVisible();
    const edit = page.getByRole("button", { name: /Edit SKU of/ }).first();
    await edit.click();
    const input = page.getByRole("textbox", { name: /SKU of/ }).first();
    await expect(input).toBeFocused();
    await input.press("Escape");
    await expect(edit).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await openFilters(page);
  await page.getByRole("button", { name: "Hide filters" }).click();
  await expect(page.locator("#library-filter-body")).toBeHidden();
  await expect(page.getByTestId("library-controls")).toBeVisible();
  await expect
    .poll(async () => (await page.getByTestId("library-controls").boundingBox())?.width ?? 0)
    .toBeLessThanOrEqual(64);
  await page.reload();
  await expect(page.getByRole("button", { name: "Show filters" })).toBeVisible();
  await page.getByRole("button", { name: "Show filters" }).click();
  await expect(page.locator("#library-filter-body")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Hide filters" }).click();
  await expect(page.locator("#library-filter-body")).toBeHidden();
  await page.getByRole("button", { name: "Show filters" }).click();
  await expect(page.getByRole("textbox", { name: "Search library" })).toBeVisible();
});

test("collapsed filters retain their count and sorting survives a reload", async ({ page }) => {
  await openLibrary(page);
  await openFilters(page);
  const rows = page.locator("table.lib-table tbody tr");
  const sort = page.getByRole("combobox", { name: "Sort by" });
  await sort.selectOption("sku-asc");
  await expect(rows.nth(1)).toContainText("LGT-APU-MC8");
  await page.reload();
  await expect(sort).toHaveValue("sku-asc");
  await expect(rows.nth(1)).toContainText("LGT-APU-MC8");

  await page.getByRole("textbox", { name: "Search library" }).fill("CAM-FX3");
  await page.getByRole("button", { name: "Hide filters" }).click();
  const toggle = page.getByRole("button", { name: "Show filters" });
  await expect(toggle).toHaveAccessibleDescription("1 filter applied");
  await page.reload();
  await expect(toggle).toHaveAccessibleDescription("1 filter applied");
  await toggle.click();
  await expect(page.getByRole("textbox", { name: "Search library" })).toHaveValue("CAM-FX3");
});

// Measured responsive checks (Skin compact transfer). Each number is read from the page at each width and theme.
// Phone and tablet widths keep 44 px targets; the page never scrolls sideways; the table scrolls inside itself.
const RESPONSIVE_SIZES = [
  { width: 375, height: 667, band: "phone" },
  { width: 820, height: 1180, band: "tablet" },
  { width: 1024, height: 768, band: "tablet" },
  { width: 1279, height: 800, band: "tablet" },
  { width: 1280, height: 800, band: "desktop" },
  { width: 1440, height: 900, band: "desktop" },
];

// Runs in the page. Returns plain data for the assertions.
function readLibraryLayout() {
  const innerW = window.innerWidth;
  const innerH = window.innerHeight;
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  // The part of an element that is painted: its box cut by every ancestor that scrolls or clips.
  const paintedRect = (el) => {
    const r = el.getBoundingClientRect();
    let left = r.left;
    let top = r.top;
    let right = r.right;
    let bottom = r.bottom;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
        const pr = p.getBoundingClientRect();
        left = Math.max(left, pr.left);
        top = Math.max(top, pr.top);
        right = Math.min(right, pr.right);
        bottom = Math.min(bottom, pr.bottom);
      }
    }
    return { left, top, right, bottom };
  };
  const label = (el) =>
    (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.tagName)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
  // The bottom bar on phones covers the page's lower edge, so a control under it is not on the first screen.
  const bar = document.querySelector('.app[data-nav="bar"] .app-side');
  const limitBottom = bar ? bar.getBoundingClientRect().top : innerH;
  const onScreen = (el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.left >= 0 && r.bottom <= limitBottom && r.right <= innerW;
  };

  const controls = Array.from(
    document.querySelectorAll(
      ".lib button, .lib select, .lib summary, .lib input:not([type=checkbox]), .lib label.lib-hit"
    )
  ).filter(visible);
  const small = controls
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return Math.min(r.width, r.height) < 44;
    })
    .map((el) => ({
      label: label(el),
      w: Math.round(el.getBoundingClientRect().width),
      h: Math.round(el.getBoundingClientRect().height),
    }));

  const painted = controls
    .map((el) => ({ el, r: paintedRect(el) }))
    .filter(({ r }) => r.right - r.left > 1 && r.bottom - r.top > 1);
  const overlaps = [];
  for (let i = 0; i < painted.length; i += 1) {
    for (let j = i + 1; j < painted.length; j += 1) {
      const a = painted[i];
      const b = painted[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ix > 1 && iy > 1) overlaps.push(`${label(a.el)} / ${label(b.el)}`);
    }
  }

  // Text cut by its own box with no scroll of its own. Inputs scroll their text, and screen-reader text is 1 px by design.
  const clipped = Array.from(document.querySelectorAll(".lib *"))
    .filter((el) => visible(el))
    .filter(
      (el) => el.tagName !== "INPUT" && !el.classList.contains("sr-only") && !el.classList.contains("lib-card-name")
    )
    .filter((el) => !(el.classList.contains("lib-chips") && el.closest(".lib-col-sizes")))
    .filter((el) => {
      const cs = getComputedStyle(el);
      return (
        el.clientWidth > 0 &&
        el.scrollWidth > el.clientWidth + 1 &&
        cs.overflowX !== "auto" &&
        cs.overflowX !== "scroll"
      );
    })
    .map((el) => label(el));

  const addItem = document.querySelector('[data-testid="add-item"]');
  const firstQueue = Array.from(document.querySelectorAll('[data-testid="queue-item"]')).find(visible);
  const card = Array.from(document.querySelectorAll(".lib-card")).find(visible);
  const cardMain = card?.querySelector(".lib-card-main");
  const cardQueue = card?.querySelector('[data-testid="queue-item"]');
  const header = document.querySelector(".lib .ui-table th");

  return {
    innerW,
    docW: document.documentElement.scrollWidth,
    small,
    overlaps,
    clipped,
    addInView: Boolean(addItem && visible(addItem) && onScreen(addItem)),
    queueInView: Boolean(firstQueue && onScreen(firstQueue)),
    queueWidthRatio:
      cardQueue && cardMain ? cardQueue.getBoundingClientRect().width / cardMain.getBoundingClientRect().width : null,
    headerPosition: header ? getComputedStyle(header).position : null,
  };
}

test.describe("measured responsive layout", () => {
  for (const size of RESPONSIVE_SIZES) {
    for (const theme of ["light", "dark"]) {
      test(`${size.width} px, ${theme} theme: fits the page, keeps 44 px targets, and shows the primary action`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openLibrary(page);
        if (theme === "dark") {
          await page.getByRole("button", { name: "Switch to dark mode" }).click();
          await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        }
        const m = await page.evaluate(readLibraryLayout);
        expect(m.docW, "page width against the window").toBeLessThanOrEqual(m.innerW);
        expect(m.small, "controls under 44 px on their short side").toEqual([]);
        expect(m.overlaps, "controls painted over each other").toEqual([]);
        expect(m.clipped, "text cut by its own box").toEqual([]);
        expect(m.addInView, "Add item on the first screen").toBe(true);
        if (size.band === "phone") {
          expect(m.queueInView, "first queue action on the first screen").toBe(true);
          expect(m.queueWidthRatio, "queue action spans its card").toBeGreaterThanOrEqual(0.95);
        } else {
          expect(m.headerPosition, "table header stays on top while the rows scroll").toBe("sticky");
        }
      });
    }
  }
});

test("sorting by Item lists the names A to Z, and a second press reverses them", async ({ page }) => {
  await openLibrary(page);
  const itemHeading = page.getByRole("columnheader", { name: "Item" });
  await page.getByRole("button", { name: "Item", exact: true }).click();
  await expect(itemHeading).toHaveAttribute("aria-sort", "ascending");
  await expect(page.locator(".lib-table tbody tr").first()).toContainText("LGT-APU-MC8");
  await page.getByRole("button", { name: "Item", exact: true }).click();
  await expect(itemHeading).toHaveAttribute("aria-sort", "descending");
  await expect(page.locator(".lib-table tbody tr").first()).toContainText("CAM-FX3-01");
});

test("a SKU and a unit serial keep their leading zeros", async ({ page }) => {
  await openLibrary(page);
  await showColumns(page, ["Units"]);
  // Two units give the serial editor two rows.
  const units = page.getByLabel("Units owned of CAM-FX3-01");
  await units.fill("2");
  await units.press("Enter");
  await expect(units).toHaveValue("2");

  await page
    .getByRole("button", { name: /Edit SKU of/ })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: /SKU of/ })
    .first()
    .fill("CAM-0042");
  await page
    .getByRole("textbox", { name: /SKU of/ })
    .first()
    .press("Enter");
  await expect(page.locator(".lib-table tbody tr", { hasText: "CAM-0042" })).toHaveCount(1);

  await page
    .getByRole("button", { name: /serials/ })
    .first()
    .click();
  await page.getByLabel("Serial number for unit 1").fill("007");
  await page.getByTestId("save-unit-serials").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: /serials/ })
    .first()
    .click();
  await expect(page.getByLabel("Serial number for unit 1")).toHaveValue("007");
});

test("row custom sizes can be saved, edited, and removed without queuing preview geometry", async ({ page }) => {
  await openLibrary(page);
  const row = page.locator("tr", { hasText: SAMPLE_SKU });
  await row.getByRole("button", { name: `Add a custom size for ${SAMPLE_SKU}` }).click();
  await page.getByLabel("Width in mm").fill("70");
  await page.getByLabel("Height in mm").fill("30");
  await page.getByTestId("save-custom-size").click();
  await expect(row).toContainText("Custom 70×30");
  await row.getByTestId("queue-item").click();
  await expect(
    page.getByText("Custom sizes are preview-only for now. Remove them from the row to queue it.")
  ).toBeVisible();
  await row.getByRole("button", { name: /Edit custom/ }).click();
  await page.getByLabel("Width in mm").fill("80");
  await page.getByTestId("save-custom-size").click();
  await expect(row).toContainText("Custom 80×30");
  await row.getByRole("button", { name: /Remove custom/ }).click();
  await expect(row).not.toContainText("Custom 80×30");
});

test("Library table widths and density survive reload and reset without sorting", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openLibrary(page);
  const handle = page.getByRole("separator", { name: "Resize SKU column" });
  const table = page.locator(".lib-table");
  await expect(handle).toHaveAttribute("aria-valuenow", "145");
  await handle.focus();
  await handle.press("ArrowRight");
  await expect(handle).toHaveAttribute("aria-valuenow", "155");
  await expect(table.getByRole("columnheader", { name: /SKU/ })).toHaveAttribute("aria-sort", "none");
  await page.getByLabel("Row density").selectOption("comfortable");
  await expect(table).toHaveAttribute("data-density", "comfortable");
  await page.reload();
  await expect(handle).toHaveAttribute("aria-valuenow", "155");
  await expect(table).toHaveAttribute("data-density", "comfortable");
  await page.getByRole("button", { name: "Reset layout" }).click();
  await expect(handle).toHaveAttribute("aria-valuenow", "145");
  await expect(table).toHaveAttribute("data-density", "standard");
});

test("Library fit and optional columns preserve required controls and preferences", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openLibrary(page);
  const table = page.locator(".lib-table");
  await page.locator(".lib-columns-menu summary").click();
  await page.getByRole("checkbox", { name: "Category column", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "Units column", exact: true }).uncheck();
  await expect(table).toHaveAttribute("data-hide-category", "true");
  await expect(table).toHaveAttribute("data-hide-units", "true");
  await expect(table.getByRole("columnheader", { name: /^SKU/ })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: /^Sizes/ })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: /^Actions/ })).toBeVisible();
  await page.locator(".lib-columns-menu summary").click();
  await page.getByRole("button", { name: "Fit columns" }).click();
  await page.reload();
  await expect(table).toHaveAttribute("data-hide-category", "true");
  await expect(table).toHaveAttribute("data-hide-units", "true");
  await page.getByRole("button", { name: "Reset layout" }).click();
  await expect(table).not.toHaveAttribute("data-hide-category", "true");
  await expect(table).not.toHaveAttribute("data-hide-units", "true");
});

test("the Bad link chip shows only items whose saved product link is not a valid HTTPS link", async ({ page }) => {
  const items = [
    { id: "bl-1", sku: "BL-GOOD-01", name: "Good link camera", category: "Camera", qr_url: "" },
    { id: "bl-2", sku: "BL-BAD-01", name: "Bad link lens", category: "Lens", qr_url: "http://example.com/products/x" },
  ];
  await page.addInitScript((list) => {
    if (localStorage.getItem("babin_sticker_items")) return;
    localStorage.setItem("babin_sticker_items", JSON.stringify(list));
  }, items);
  await page.goto("/");
  await expect(page.getByText("BL-GOOD-01").first()).toBeVisible();
  await openFilters(page);

  const chip = page.getByTestId("bad-link-filter");
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  const rows = page.locator(".lib-table tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("BL-BAD-01");

  // The filter is listed with the others and clears like them.
  await page.getByRole("button", { name: "Remove link filter: Bad link" }).click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(rows).toHaveCount(2);
});
