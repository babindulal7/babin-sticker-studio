// ST-20 follow-ups: what the pre-merge review of the Print Queue tabs and shortcuts found.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });
const tab = (page, name) => page.getByRole("tab", { name, exact: true });

async function openApp(page) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
}

async function queueFirstItem(page) {
  await page
    .getByRole("button", { name: /^Add .* to print queue$/ })
    .first()
    .click();
}

// Opens one of the Print Queue tabs: the page first, then the tab.
async function openPrintTab(page, name) {
  await nav(page, /Print Queue/).click();
  await tab(page, name).click();
}

test("Verify puts the cursor in the scan box, so a scanner's Enter records a read", async ({ page }) => {
  await openApp(page);
  await queueFirstItem(page);
  await openPrintTab(page, "Verify");
  await expect(page.locator("#scan-input")).toBeFocused();
  await page.keyboard.type("CAM-FX3-01");
  await page.keyboard.press("Enter");
  await expect(page.locator("#scan-check")).toBeVisible();
  await expect(page.locator("#scan-check")).toContainText("1/1 passed");
});

test("a scan check keeps its reads when the page moves to another tab and back", async ({ page }) => {
  await openApp(page);
  await queueFirstItem(page);
  await openPrintTab(page, "Verify");
  await page.keyboard.type("CAM-FX3-01");
  await page.keyboard.press("Enter");
  await expect(page.locator("#scan-check")).toContainText("1/1 passed");
  await tab(page, "Job history").click();
  await expect(page.locator("#job-history")).toBeVisible();
  await tab(page, "Verify").click();
  await expect(page.locator("#scan-check")).toContainText("1/1 passed");
});

test("Verify remains available for warning-only mixed-size queues", async ({ page }) => {
  await page.addInitScript(() => {
    const item = { id: "demo-1", sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" };
    localStorage.setItem(
      "babin_sticker_queue",
      JSON.stringify([
        { item, templateId: "t3", qty: 1 },
        { item, templateId: "t2x", qty: 1 },
      ])
    );
  });
  await openApp(page);
  await openPrintTab(page, "Verify");
  await expect(page.locator("#scan-input")).toBeVisible();
  await expect(page.getByText(/scan check is not available while the print job is blocked/)).toHaveCount(0);
});

test("arrow keys, Home and End move between the Print Queue tabs and keep the focus on the tab", async ({ page }) => {
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await tab(page, "Queue").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Job history")).toBeFocused();
  await expect(tab(page, "Job history")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(tab(page, "Verify")).toBeFocused();
  await expect(tab(page, "Verify")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Queue")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(tab(page, "Queue")).toBeFocused();
  await expect(tab(page, "Queue")).toHaveAttribute("aria-selected", "true");
});

test("Alt+digit still switches pages while a checkbox has focus", async ({ page }) => {
  await openApp(page);
  await page.getByRole("checkbox").first().focus();
  await page.keyboard.press("Alt+2");
  await expect(nav(page, /Designer/)).toHaveAttribute("aria-current", "page");
});

test("clicking inside a page after switching to it leaves the list scrollable by keyboard", async ({ page }) => {
  await page.addInitScript(() => {
    const items = Array.from({ length: 60 }, (_, i) => ({
      id: `bulk-${i}`,
      sku: i === 0 ? "CAM-FX3-01" : `BULK-${i}`,
      name: `Bulk item ${i}`,
      category: "Camera",
    }));
    localStorage.setItem("babin_sticker_items", JSON.stringify(items));
  });
  await openApp(page);
  await nav(page, /Designer/).click();
  await nav(page, /Library/).click();
  await expect(page.locator("main")).toBeFocused();
  // The SKU, name and category are editable boxes now, so press plain text: the row's status.
  await page
    .getByRole("row")
    .filter({ has: page.getByRole("textbox", { name: "Name of BULK-3", exact: true }) })
    .getByText("Not printed")
    .click();
  await expect(page.locator("main")).not.toBeFocused();
  await page.keyboard.press("PageDown");
  await expect
    .poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll("main *")].map((el) => el.scrollTop))))
    .toBeGreaterThan(0);
});

for (const width of [320, 360]) {
  test(`every header entry fits a ${width}px phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await openApp(page);
    // The phone bar shows the four destinations; hidden buttons are not counted.
    const boxes = await page.locator("nav button").evaluateAll((buttons) =>
      buttons
        .filter((b) => {
          const rect = b.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && getComputedStyle(b).display !== "none";
        })
        .map((b) => b.getBoundingClientRect().toJSON())
    );
    expect(boxes).toHaveLength(4);
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
    }
  });
}

for (const size of [
  { width: 1440, height: 420 },
  { width: 1440, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`Job history opens at its top and stays there once it has loaded, ${size.width} x ${size.height}`, async ({
    page,
  }) => {
    // A slow history read, as through the desktop app's file store, of a history longer than the column.
    await page.addInitScript(() => {
      window.storage = {
        get: async (key) => {
          if (key === "babin_job_history") await new Promise((resolve) => setTimeout(resolve, 700));
          const value = localStorage.getItem(key);
          return value == null ? null : { value };
        },
        set: async () => ({ ok: true }),
      };
    });
    await page.setViewportSize(size);
    await openApp(page);
    await queueFirstItem(page);
    await openPrintTab(page, "Job history");
    // The summary takes the focus. The section is closed, so its job list stays out of view until it is opened.
    await expect(page.locator("#job-history-title")).toBeFocused();
    await expect(page.locator("#job-history-title")).toBeInViewport({ ratio: 1 });
    expect(await page.getByTestId("print-scroll-area").evaluate((el) => el.scrollTop)).toBe(0);
    await expect(page.getByText("No job has been printed or exported yet.")).toBeHidden();
    // Opening it shows the loaded panel, and the page still stays at its top.
    await page.locator("#job-history-title").click();
    await expect(page.getByText("No job has been printed or exported yet.")).toBeVisible();
    await expect(page.locator("#job-history-title")).toBeInViewport({ ratio: 1 });
    expect(await page.getByTestId("print-scroll-area").evaluate((el) => el.scrollTop)).toBe(0);
    await expect(page.locator("nav")).toBeInViewport({ ratio: 1 });
  });
}

test("closing a dialog gives focus back to the page", async ({ page }) => {
  await openApp(page);
  await page.getByRole("checkbox").first().focus();
  await page.keyboard.press("Alt+2");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Control+,");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("main")).toBeFocused();
});

test("every header entry fits a 320px phone with a very large queue", async ({ page }) => {
  await page.addInitScript(() => {
    const item = { id: "demo-1", sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" };
    localStorage.setItem("babin_sticker_queue", JSON.stringify([{ item, templateId: "t3", qty: 2000 }]));
  });
  await page.setViewportSize({ width: 320, height: 700 });
  await openApp(page);
  const boxes = await page
    .locator("nav button")
    .evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().toJSON()));
  for (const box of boxes) expect(box.right).toBeLessThanOrEqual(320);
});

for (const [entry, target] of [
  ["Verify", "#scan-input"],
  ["Job history", "#job-history-title"],
]) {
  test(`${entry} waits for an open dialog to close before it takes focus`, async ({ page }) => {
    // A history read slow enough to open Settings while the request is still pending.
    await page.addInitScript(() => {
      window.__historyRead = false;
      window.storage = {
        get: async (key) => {
          if (key === "babin_job_history") {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            window.__historyRead = true;
          }
          const value = localStorage.getItem(key);
          return value == null ? null : { value };
        },
        set: async () => ({ ok: true }),
      };
    });
    await openApp(page);
    await queueFirstItem(page);
    await openPrintTab(page, entry);
    await page.keyboard.press("Control+,");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // The history has loaded while the dialog is open. The Verify tab does not show the history, so the read's own
    // flag says so; the Job history panel has loaded inside its closed section, so it is attached but not shown.
    await page.waitForFunction(() => window.__historyRead === true);
    if (entry === "Job history") {
      await expect(page.getByText("No job has been printed or exported yet.")).toBeAttached();
    }
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(target)).toBeFocused();
  });
}
