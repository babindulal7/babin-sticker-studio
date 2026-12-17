// Wave 2C responsive layout checks (Fable audit UI-01, UI-02, UI-03 and UI-11), each at the width its finding names.
// The Library filter rail starts folded at 768 and 1024 px, so the table has the room, and its Show filters control
// stays reachable. The folded dock keeps the search field out of view. The Designer's Selected products buttons stay
// inside their column at 768 px. Production at 700 px uses one full column, with no empty gutter beside it.
import { test, expect } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

const SAMPLE_SKU = "CAM-FX3-01";

async function openLibrary(page) {
  await page.goto("/");
  await expect(page.getByText(SAMPLE_SKU).first()).toBeVisible();
}

// Opens the Designer for the sample item: the row's Design button where it shows, otherwise the selection bar.
async function openDesigner(page) {
  const row = page.locator("tr, .lib-card").filter({ hasText: SAMPLE_SKU }).first();
  const design = row.getByRole("button", { name: "Design", exact: true }).first();
  if (await design.isVisible()) {
    await design.click();
  } else {
    await row.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: /^Design 1 selected$/ }).click();
  }
  await expect(page.getByTestId("designer-controls")).toBeVisible();
}

// Opens Production. Below 768 px it lives in the More sheet of the bottom bar.
async function openProduction(page) {
  const direct = page.locator("nav").getByRole("button", { name: "Production", exact: true });
  if (await direct.first().isVisible()) {
    await direct.first().click();
  } else {
    await page.locator("nav").getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Production", exact: true }).click();
  }
  await expect(page.getByRole("heading", { name: "Production workspace" })).toBeVisible();
}

const noHorizontalScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// True when the element is the topmost element at its centre, so a click there would reach it.
const isReachable = (locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return Boolean(hit) && (hit === el || el.contains(hit));
  });

// UI-01: the table needs the room the filter rail takes. At 768 and 1024 px the rail starts folded, and the folded rail
// keeps its Show filters control on screen and reachable.
for (const width of [768, 1024]) {
  test(`UI-01 Library at ${width} px starts with the filter rail folded and its Show filters control reachable`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1024 });
    await openLibrary(page);
    await expect(page.locator(".lib")).toHaveAttribute("data-filters", "collapsed");
    const show = page.getByRole("button", { name: "Show filters" });
    await expect(show).toBeVisible();
    expect(await isReachable(show), "Show filters must be the topmost element at its centre").toBe(true);
    expect(await noHorizontalScroll(page), "page-wide horizontal scroll").toBe(true);
  });
}

// UI-11: the search field sits in the filter rail, and its placeholder is cut off in the narrow dock. At 768 and 1024 px
// the folded rail keeps that field out of the dock until the user opens the filters.
for (const width of [768, 1024]) {
  test(`UI-11 Library at ${width} px keeps the search field out of the folded filter dock`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1024 });
    await openLibrary(page);
    await expect(page.getByRole("textbox", { name: "Search library" })).toBeHidden();
  });
}

// UI-11: with the filter rail open, the whole expanded placeholder fits its search field. The rail is 240 px at 1024 px
// and 244 px at 1280 px, so the placeholder is measured against the field's text area at each width.
for (const [width, rail] of [
  [1024, 240],
  [1280, 244],
]) {
  test(`UI-11 Library at ${width} px shows the whole search placeholder with the filter rail open`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1024 });
    await openLibrary(page);
    const toggle = page.locator(".lib-filter-toggle");
    if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
    const search = page.getByRole("textbox", { name: "Search library" });
    await expect(search).toBeVisible();
    const field = await search.evaluate((input) => {
      const style = getComputedStyle(input);
      const box = input.getBoundingClientRect();
      const textArea =
        box.width -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth);
      const probe = document.createElement("span");
      probe.textContent = input.placeholder;
      for (const property of [
        "fontStyle",
        "fontVariant",
        "fontWeight",
        "fontStretch",
        "fontSize",
        "fontFamily",
        "letterSpacing",
      ]) {
        probe.style[property] = style[property];
      }
      probe.style.position = "absolute";
      probe.style.visibility = "hidden";
      probe.style.whiteSpace = "pre";
      document.body.appendChild(probe);
      const textWidth = probe.getBoundingClientRect().width;
      probe.remove();
      return {
        placeholder: input.placeholder,
        textArea,
        textWidth,
        rail: document.querySelector(".lib-controls").getBoundingClientRect().width,
      };
    });
    expect(Math.round(field.rail), "filter rail width").toBe(rail);
    expect(field.textWidth, `"${field.placeholder}" is wider than its field`).toBeLessThanOrEqual(field.textArea);
  });
}

// UI-02: at 768 px the Selected products column is 140 px wide. Its buttons wrap inside it instead of running past the border.
test("UI-02 Designer at 768 px keeps the Selected products buttons inside their column", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openLibrary(page);
  await openDesigner(page);
  await expect(page.getByRole("button", { name: "Add from Library", exact: true })).toBeVisible();
  const buttons = await page.evaluate(() => {
    const column = document.querySelector(".dsg-selection");
    const box = column.getBoundingClientRect();
    return Array.from(column.querySelectorAll("button"))
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => {
        const r = button.getBoundingClientRect();
        return {
          label: button.textContent.trim().slice(0, 40),
          scrollWidth: button.scrollWidth,
          clientWidth: button.clientWidth,
          insideColumn: r.left >= box.left - 0.5 && r.right <= box.right + 0.5,
        };
      });
  });
  expect(
    buttons.filter((button) => button.scrollWidth > button.clientWidth + 1),
    "button labels wider than their button"
  ).toEqual([]);
  expect(
    buttons.filter((button) => !button.insideColumn),
    "buttons past the column edge"
  ).toEqual([]);
});

// UI-03: the legacy 641-1000 px rule added a 155 px track beside the content, leaving an empty gutter at 641-767 px.
// At 700 px the tool strip sits above the content, and the content spans one full column.
test("UI-03 Production at 700 px uses one full column with no empty gutter", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await openLibrary(page);
  await openProduction(page);
  const content = await page.locator(".studio-production-content").boundingBox();
  const tools = await page.locator(".studio-production-nav").boundingBox();
  expect(content.width, "content width").toBeGreaterThanOrEqual(690);
  expect(tools.y + tools.height, "tool strip bottom against the content top").toBeLessThanOrEqual(content.y + 1);
  expect(await noHorizontalScroll(page), "page-wide horizontal scroll").toBe(true);
});
