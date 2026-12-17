// Browser checks for the app shell (DESIGN_PLAN C6, F3.7): the three layout modes, the phone More sheet, keyboard
// order, the Ctrl+/ shortcut guard, no horizontal scroll, touch-target size, and the save-failure banner.
import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

const SIZES = {
  full: { width: 1440, height: 900 },
  rail: { width: 1100, height: 800 },
  bar: { width: 390, height: 700 },
};

async function openApp(page, size = SIZES.full) {
  await page.setViewportSize(size);
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
}

// Opens a page by its navigation name. On the phone bar Job history, Import and Production live in the More sheet.
async function goTo(page, name) {
  const button = nav(page, name);
  if (await button.isVisible()) {
    await button.click();
    return;
  }
  await page.locator("nav").getByRole("button", { name: "More" }).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
}

const hasNoHorizontalScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe("collapsible sidebar", () => {
  test("the desktop sidebar folds to the icon rail, stays folded after a reload, and opens again", async ({ page }) => {
    await openApp(page, SIZES.full);
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    await expect(page.locator(".app-brand-word")).toBeHidden();

    await page.reload();
    await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");

    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "full");
    await expect(page.locator(".app-nav-label").first()).toBeVisible();
  });

  test("tablet and phone widths have no sidebar toggle", async ({ page }) => {
    await openApp(page, SIZES.rail);
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    await expect(page.getByRole("button", { name: /sidebar$/ })).toHaveCount(0);
  });
});

test.describe("layout modes", () => {
  test("1440 wide shows the labelled sidebar", async ({ page }) => {
    await openApp(page, SIZES.full);
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "full");
    const box = await page.locator("aside.app-side").boundingBox();
    expect(Math.round(box.width)).toBe(216);
    await expect(page.locator(".app-nav-label").first()).toBeVisible();
    await expect(page.locator(".app-brand-word")).toBeVisible();
    await expect(page.locator(".app-nav-more")).toBeHidden();
  });

  test("desktop compact shell retains accessible navigation and header spacing", async ({ page }) => {
    await openApp(page, SIZES.full);
    const finePointer = await page.evaluate(() => matchMedia("(pointer:fine)").matches);
    if (finePointer) {
      await expect(page.locator(".app-header")).toHaveCSS("padding-left", "16px");
      await expect(page.locator(".app-title")).toHaveCSS("font-size", "20px");
    }
    const item = await page.locator(".app-nav-item").first().boundingBox();
    expect(item.height).toBeGreaterThanOrEqual(44);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  });

  test("1100 wide shows the icon and label rail", async ({ page }) => {
    await openApp(page, SIZES.rail);
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    const box = await page.locator("aside.app-side").boundingBox();
    expect(Math.round(box.width)).toBe(108);
    // The rail keeps the labels: every destination is still readable.
    await expect(page.locator("nav .app-nav-label").filter({ hasText: "Print Queue" })).toBeVisible();
    await expect(page.locator(".app-nav-more")).toBeHidden();
  });

  test("Skin desktop navigation collapses to rail and restores across viewport changes", async ({ page }) => {
    await openApp(page, SIZES.full);
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    expect(Math.round((await page.locator(".app-side").boundingBox()).width)).toBe(60);
    await expect(page.locator(".app")).toHaveAttribute("data-desktop-collapsed", "true");
    await expect(nav(page, /^Library$/)).toHaveAttribute("aria-current", "page");
    await nav(page, /^Designer$/).click();
    await expect(page.locator("#page-title")).toHaveText("Designer");
    await page.setViewportSize(SIZES.bar);
    await expect(page.getByRole("button", { name: "Expand sidebar" })).toHaveCount(0);
    await page.setViewportSize(SIZES.full);
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "full");
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  });

  test("collapsing keeps focus on the toggle, and the collapsed sidebar is remembered on the next visit", async ({
    page,
  }) => {
    await openApp(page, SIZES.full);
    const toggle = page.getByRole("button", { name: "Collapse sidebar" });
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeFocused();

    await page.reload();
    await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    expect(Math.round((await page.locator("aside.app-side").boundingBox()).width)).toBe(60);
    await expect(page.locator(".app")).toHaveAttribute("data-desktop-collapsed", "true");

    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await page.reload();
    await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "full");
    expect(Math.round((await page.locator("aside.app-side").boundingBox()).width)).toBe(216);
  });

  test("the bands change exactly at 768 and 1280", async ({ page }) => {
    await openApp(page, { width: 1280, height: 800 });
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "full");
    await page.setViewportSize({ width: 1279, height: 800 });
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    await page.setViewportSize({ width: 768, height: 900 });
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "rail");
    await page.setViewportSize({ width: 767, height: 900 });
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "bar");
  });

  test("390 wide shows the bottom tab bar under the page, with More", async ({ page }) => {
    await openApp(page, SIZES.bar);
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "bar");
    const side = await page.locator("aside.app-side").boundingBox();
    const main = await page.locator("main").boundingBox();
    expect(side.y).toBeGreaterThanOrEqual(main.y + main.height - 1);
    expect(Math.round(side.y + side.height)).toBeLessThanOrEqual(700);
    expect(side.height).toBeGreaterThanOrEqual(58);
    await expect(nav(page, /Library/)).toBeVisible();
    await expect(nav(page, /Designer/)).toBeVisible();
    await expect(nav(page, /Print Queue/)).toBeVisible();
    await expect(nav(page, /Verify/)).toBeVisible();
    await expect(page.locator("nav").getByRole("button", { name: "More" })).toBeVisible();
    await expect(nav(page, /Import/)).toBeHidden();
    await expect(nav(page, /Production/)).toBeHidden();
  });
});

// The phone bottom bar: every tab centres its icon (More included), and no label is cut off, even at 320 px.
test.describe("the phone bottom bar", () => {
  for (const [mode, size] of [
    ["small phone", { width: 320, height: 568 }],
    ["phone", SIZES.bar],
  ]) {
    test(`every tab centres its icon, More included, in ${mode} mode (${size.width} x ${size.height})`, async ({
      page,
    }) => {
      await openApp(page, size);
      const tabs = await page.locator("nav > button").evaluateAll((buttons) =>
        buttons
          .filter((button) => button.getClientRects().length > 0)
          .map((button) => {
            const box = button.getBoundingClientRect();
            const icon = button.querySelector("svg").getBoundingClientRect();
            return {
              name: button.getAttribute("aria-label"),
              offset: icon.left + icon.width / 2 - (box.left + box.width / 2),
            };
          })
      );
      expect(tabs.map((tab) => tab.name)).toEqual(["Library", "Designer", "Print Queue", "Verify", "More"]);
      for (const tab of tabs) expect(Math.abs(tab.offset), tab.name).toBeLessThanOrEqual(1);
    });
  }

  test("no bottom bar label is cut off at 320 px, and the Print Queue tab reads in full", async ({ page }) => {
    await openApp(page, { width: 320, height: 568 });
    const cut = await page
      .locator("nav .app-nav-label")
      .evaluateAll((labels) =>
        labels
          .filter((label) => label.getClientRects().length > 0 && label.scrollWidth > label.clientWidth + 0.5)
          .map((label) => label.textContent)
      );
    expect(cut).toEqual([]);
    await expect(nav(page, /Print Queue/).locator(".app-nav-label")).toHaveText("Print");
  });
});

// On a phone the Production tool strip scrolls sideways. A fade on its trailing edge shows that more tools lie beyond
// it, and the fade goes once the strip is scrolled to its end.
test.describe("the Production tool strip on a phone", () => {
  for (const [mode, size] of [
    ["small phone", { width: 320, height: 568 }],
    ["phone", SIZES.bar],
  ]) {
    test(`fades its trailing edge only while tools are out of view, in ${mode} mode (${size.width} x ${size.height})`, async ({
      page,
    }) => {
      await openApp(page, size);
      await goTo(page, "Production");
      const strip = page.getByTestId("production-controls");
      await expect(strip).toBeVisible();
      const fade = () => strip.evaluate((element) => getComputedStyle(element).maskImage);
      expect(await strip.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
      await expect.poll(fade).toContain("linear-gradient");
      await strip.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
      });
      await expect.poll(fade).toBe("none");
      await expect(page.getByRole("button", { name: "Layout draft" })).toBeInViewport();
    });
  }
});

// Settings: category tabs form a column on desktop, a row on tablet, and a two-column grid on phones.
// Every category stays reachable, and browser-mode updates remain read-only.
const APP_VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test.describe("settings", () => {
  const SETTINGS_SIZES = {
    "small phone": { width: 320, height: 568 },
    phone: { width: 375, height: 667 },
    "wide phone": { width: 390, height: 844 },
    "phone edge": { width: 767, height: 1024 },
    "tablet edge": { width: 768, height: 1024 },
    tablet: { width: 820, height: 1180 },
    "desktop short": { width: 1024, height: 768 },
    "rail edge": { width: 1279, height: 800 },
    "side list edge": { width: 1280, height: 800 },
    desktop: { width: 1440, height: 900 },
  };
  for (const [mode, size] of Object.entries(SETTINGS_SIZES)) {
    test(`every settings category is reachable in ${mode} mode (${size.width} x ${size.height})`, async ({ page }) => {
      await openApp(page, size);
      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      const dialog = page.getByRole("dialog", { name: "App & Sticker Settings" });
      await expect(dialog).toBeVisible();
      const tabs = dialog.getByRole("tab");
      await expect(tabs).toHaveCount(4);
      await expect(dialog.getByRole("tablist", { name: "Settings categories" })).toHaveAttribute(
        "aria-orientation",
        size.width >= 1280 ? "vertical" : "horizontal"
      );
      await expect(tabs).toHaveText(["Brand", "Printing", "Backup", "Updates"]);
      // The opening sheet/dialog animates its position. Measure the entire tab strip in one frame
      // after the finite opening animations and fonts settle, so bounds share the same coordinates.
      await dialog.evaluate(async (element) => {
        await document.fonts.ready;
        const animations = [...element.getAnimations(), ...(element.parentElement?.getAnimations() ?? [])];
        await Promise.all(
          animations
            .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
            .map((animation) => animation.finished.catch(() => undefined))
        );
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const { list, boxes } = await dialog.getByRole("tablist").evaluate((element) => {
        const bounds = (node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return { x, y, width, height };
        };
        return { list: bounds(element), boxes: [...element.querySelectorAll('[role="tab"]')].map(bounds) };
      });
      expect(boxes).toHaveLength(4);
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(list.x - 0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(list.x + list.width + 0.5);
        expect(box.y).toBeGreaterThanOrEqual(list.y - 0.5);
        expect(box.y + box.height).toBeLessThanOrEqual(list.y + list.height + 0.5);
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      if (size.width >= 1280) expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
      else expect(boxes[1].x).toBeGreaterThan(boxes[0].x);
      if (size.width < 768) {
        expect(boxes[2].y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height - 0.5);
        expect(boxes[3].y).toBeGreaterThanOrEqual(boxes[1].y + boxes[1].height - 0.5);
        expect(boxes[3].x).toBeGreaterThan(boxes[2].x);
      }
      for (const name of ["Brand", "Printing", "Backup", "Updates"]) {
        const tab = dialog.getByRole("tab", { name, exact: true });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await expect(dialog.getByRole("tabpanel", { name, exact: true })).toBeVisible();
        await expect(dialog.getByRole("tabpanel")).toHaveCount(1);
        expect(await hasNoHorizontalScroll(page)).toBe(true);
      }
    });
  }

  test("Backup retains read-only software version information", async ({ page }) => {
    await openApp(page, SIZES.full);
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    const dialog = page.getByRole("dialog", { name: "App & Sticker Settings" });
    await dialog.getByRole("tab", { name: "Backup" }).click();
    const update = dialog.getByRole("group", { name: "Software update" });
    await expect(update).toContainText(`Current application version: ${APP_VERSION}`);
    await expect(update.locator("button, input, select, textarea")).toHaveCount(0);
  });

  test("Updates shows the installed version without desktop update actions in browser mode", async ({ page }) => {
    await openApp(page, SIZES.full);
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    const dialog = page.getByRole("dialog", { name: "App & Sticker Settings" });
    await dialog.getByRole("tab", { name: "Updates", exact: true }).click();
    const panel = dialog.getByTestId("software-update-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(`Installed version: v${APP_VERSION}`);
    await expect(panel).toContainText("Running in browser mode");
    await expect(panel.getByRole("button", { name: "Check for Updates" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Download Update" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Backup & Restart to Install" })).toHaveCount(0);
  });
});

test.describe("the phone More sheet", () => {
  test("opens a dialog, Escape closes it and focus returns to More", async ({ page }) => {
    await openApp(page, SIZES.bar);
    const more = page.locator("nav").getByRole("button", { name: "More" });
    await more.click();
    const dialog = page.getByRole("dialog", { name: "More" });
    await expect(dialog).toBeVisible();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    // It is a dialog, not a second navigation landmark.
    await expect(page.locator("nav")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(more).toBeFocused();
    await expect(more).toHaveAttribute("aria-expanded", "false");
  });

  test("choosing Production closes the sheet, opens the page and moves focus to it", async ({ page }) => {
    await openApp(page, SIZES.bar);
    await goTo(page, "Production");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("main")).toBeFocused();
    await expect(page.locator("h1#page-title")).toHaveText("Production");
    await expect(page.locator("nav .app-nav-more")).toHaveAttribute("data-current", "true");
  });

  test("Job history from the sheet opens the print page with the history expanded", async ({ page }) => {
    await openApp(page, SIZES.bar);
    await goTo(page, "Job history");
    await expect(page.locator("details#job-history")).toHaveJSProperty("open", true);
  });

  test("the page shortcuts and slash stay out of an open sheet", async ({ page }) => {
    await openApp(page, SIZES.bar);
    await page.locator("nav").getByRole("button", { name: "More" }).click();
    await page.keyboard.press("Alt+2");
    await page.keyboard.press("/");
    await expect(nav(page, /Designer/)).not.toHaveAttribute("aria-current", "page");
    await expect(page.locator("#quick-search-input")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(1);
  });
});

test.describe("keyboard", () => {
  test("Tab order starts at the skip link, then the brand, then the navigation", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Go to Library" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(nav(page, /^Library$/)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(nav(page, /^Designer$/)).toBeFocused();
  });

  test("the skip link moves focus to the page", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
  });

  test("Ctrl+/ opens Quick Search, but never while a text field has focus, and Alt+Ctrl+/ does not", async ({
    page,
  }) => {
    await openApp(page);
    const field = page.getByRole("textbox").first();
    await field.focus();
    await page.keyboard.press("Control+/");
    await expect(page.locator("#quick-search-input")).toHaveCount(0);
    await expect(field).toBeFocused();
    await page.locator("#page-title").click();
    await page.keyboard.press("Alt+Control+/");
    await expect(page.locator("#quick-search-input")).toHaveCount(0);
    await page.keyboard.press("Control+/");
    await expect(page.locator("#quick-search-input")).toBeVisible();
  });

  // The Quick Scan hint shows "/", so a bare slash outside a text field opens the search, and inside one it types.
  test("a bare slash opens Quick Search outside text fields, as the Quick Scan hint says, and types inside a text field", async ({
    page,
  }) => {
    await openApp(page);
    const quickScan = page.getByRole("button", { name: "Quick Scan" });
    await expect(quickScan).toHaveAttribute("aria-keyshortcuts", "/");
    await expect(quickScan.locator("kbd")).toHaveText("/");
    await page.locator("#page-title").click();
    await page.keyboard.press("/");
    await expect(page.locator("#quick-search-input")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#quick-search-input")).toHaveCount(0);
    // The Library search field is the text field on this page. The filter rail starts folded below 1480 px.
    const railToggle = page.getByRole("button", { name: /^(Show|Hide) filters$/ });
    if ((await railToggle.getAttribute("aria-expanded")) === "false") await railToggle.click();
    const field = page.getByRole("textbox", { name: "Search library" });
    await field.focus();
    await page.keyboard.press("/");
    await expect(field).toHaveValue("/");
    await expect(page.locator("#quick-search-input")).toHaveCount(0);
  });

  test("Alt+1 to Alt+5 still switch pages and the title follows", async ({ page }) => {
    await openApp(page);
    await page.locator("#page-title").click();
    const expected = ["Library", "Designer", "Print Queue", "Import", "Production"];
    for (let i = 0; i < expected.length; i += 1) {
      await page.keyboard.press(`Alt+${i + 1}`);
      await expect(page.locator("h1#page-title")).toHaveText(expected[i]);
    }
  });
});

test.describe("header and page title", () => {
  test("the page title, subtitle and counts follow the data", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("h1#page-title")).toHaveText("Library");
    await expect(page.locator(".app-subtitle")).toHaveText("3 items");
    await expect(page.locator("main")).toHaveAttribute("aria-labelledby", "page-title");
    await expect(page.locator("nav #nav-count-library")).toHaveText("3");
    // Nothing queued: no badge.
    await expect(page.locator("nav #nav-count-print")).toHaveCount(0);
    await nav(page, /Print Queue/).click();
    await expect(page.locator(".app-subtitle")).toHaveText("Nothing queued");
  });

  test("the theme toggle switches the theme and the browser theme colour", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#F7F7F8");
    await page.getByRole("button", { name: "Switch to dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#090A0D");
    await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  });

  test("a save shows the saved status in the header", async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId("save-status")).toContainText(/Saved/);
  });

  test("Quick Scan has its name at every width", async ({ page }) => {
    for (const size of Object.values(SIZES)) {
      await openApp(page, size);
      await expect(page.getByRole("button", { name: "Quick Scan" })).toBeVisible();
      await expect(page.getByRole("button", { name: "App Settings & Branding" })).toBeVisible();
    }
  });

  test("the Designer header names the item the Designer shows, before one is chosen", async ({ page }) => {
    await openApp(page, SIZES.full);
    await nav(page, /^Designer$/).click();
    const shown = page.getByTestId("designer-equipment-name");
    await expect(shown).toBeVisible();
    const name = (await shown.textContent()).trim();
    expect(name).not.toBe("");
    await expect(page.locator(".app-subtitle")).toHaveText(name);
  });
});

test.describe("every page fits every width", () => {
  const PAGES = ["Library", "Designer", "Print Queue", "Import", "Production"];
  // The widths of DESIGN_PLAN C6, plus the three layout modes above.
  const FIT_SIZES = {
    ...SIZES,
    "desktop short": { width: 1024, height: 600 },
    "tablet portrait": { width: 768, height: 1024 },
    "phone short": { width: 390, height: 650 },
  };
  for (const [mode, size] of Object.entries(FIT_SIZES)) {
    test(`no horizontal scroll in ${mode} mode (${size.width} x ${size.height})`, async ({ page }) => {
      await openApp(page, size);
      for (const name of PAGES) {
        await goTo(page, name);
        await expect(page.locator("h1#page-title")).toHaveText(name);
        expect(await hasNoHorizontalScroll(page), `${name} at ${size.width}`).toBe(true);
      }
    });
  }
});

test.describe("touch targets", () => {
  for (const [mode, size] of Object.entries(SIZES)) {
    test(`shell controls are at least 44 px in ${mode} mode`, async ({ page }) => {
      await openApp(page, size);
      const small = await page.evaluate(() => {
        const found = [];
        const roots = document.querySelectorAll("aside.app-side, header.app-header");
        for (const root of roots) {
          for (const el of root.querySelectorAll("button, a, input, select, summary")) {
            if (el.getClientRects().length === 0) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 43.5 || r.height < 43.5) {
              found.push(
                `${el.getAttribute("aria-label") || el.textContent.trim()} ${Math.round(r.width)}x${Math.round(r.height)}`
              );
            }
          }
        }
        return found;
      });
      expect(small).toEqual([]);
    });
  }
});

test.describe("storage failure", () => {
  test("a failing save raises one alert banner with Try again, and nothing else does", async ({ page }) => {
    await page.addInitScript(() => {
      const original = Storage.prototype.setItem;
      window.__failSaves = false;
      Storage.prototype.setItem = function setItem(...args) {
        if (window.__failSaves) throw new Error("quota test");
        return original.apply(this, args);
      };
    });
    await page.setViewportSize(SIZES.full);
    await page.goto("/");
    await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);

    await page.evaluate(() => {
      window.__failSaves = true;
    });
    await nav(page, /Designer/).click();
    const alert = page.getByRole("alert");
    await expect(alert).toHaveCount(1);
    await expect(alert).toContainText("Changes are not being saved");
    await expect(page.getByTestId("save-status")).toContainText("Not saved");

    await page.evaluate(() => {
      window.__failSaves = false;
    });
    await alert.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByTestId("save-status")).toContainText(/Saved/);
  });
});

test.describe("favicon", () => {
  test("the page links a favicon the app serves, and nothing it loads is missing", async ({ page }) => {
    const missing = [];
    page.on("response", (response) => {
      if (response.status() >= 400) missing.push(`${response.status()} ${response.url()}`);
    });
    await openApp(page);
    const link = page.locator('link[rel~="icon"]');
    await expect(link).toHaveCount(1);
    const icon = await page.request.get(new URL(await link.getAttribute("href"), page.url()).href);
    expect(icon.status()).toBe(200);
    expect(icon.headers()["content-type"]).toMatch(/image/);
    // Browsers also ask for /favicon.ico on their own, so that path must be served too, and it must decode as an image.
    expect((await page.request.get("/favicon.ico")).status()).toBe(200);
    const decodedWidth = await page.evaluate(async () => {
      const image = new Image();
      image.src = "/favicon.ico";
      await image.decode();
      return image.naturalWidth;
    });
    expect(decodedWidth).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
