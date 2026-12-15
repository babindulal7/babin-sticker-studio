// Browser checks for the Production restyle (DESIGN_PLAN D5): tool navigation on the right (and a strip on the
// phone), the remembered tool, one alert per tool, disabled primaries that say why, quiet empty forms, 44 px
// targets and no horizontal scroll. The smoke and customOutput specs keep the behaviour; this file checks the look.
import { test, expect } from "@playwright/test";

const SIZES = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};
const TOOLS = ["Overview", "Verify / lookup", "Dimensions", "Costs", "Placement", "Layout draft"];

async function openApp(page, size = SIZES.desktop) {
  await page.setViewportSize(size);
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
}

// Opens Production. On the phone bar Production lives in the More sheet.
async function openProduction(page, size = SIZES.desktop) {
  await openApp(page, size);
  const navButton = page.locator("nav").getByRole("button", { name: /Production/ });
  if (await navButton.isVisible()) {
    await navButton.click();
  } else {
    await page.locator("nav").getByRole("button", { name: "More" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Production/ })
      .click();
  }
  await expect(page.getByRole("heading", { name: "Production workspace" })).toBeVisible();
}

const tool = (page, name) => page.getByTestId("production-controls").getByRole("button", { name, exact: true });

const noHorizontalScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Every visible button in the Production page is at least 44 px high, except the layout canvas elements (they
// sit on a 70 x 30 mm drawing, and their chips beside it are the 44 px targets).
async function smallTargets(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".studio-production button")]
      .filter((el) => el.offsetParent !== null && !el.classList.contains("prod-canvas-el"))
      .map((el) => ({
        text: el.textContent.trim() || el.getAttribute("aria-label"),
        h: el.getBoundingClientRect().height,
      }))
      .filter((x) => x.h < 43.5)
  );
}

test.describe("tool navigation", () => {
  test("the tools sit to the right of the content, and the current tool is marked", async ({ page }) => {
    await openProduction(page);
    const tools = page.getByTestId("production-controls");
    const content = page.locator(".studio-production-content");
    const a = await tools.boundingBox();
    const b = await content.boundingBox();
    expect(b.x + b.width).toBeLessThanOrEqual(a.x + 1);
    await expect(tool(page, "Overview")).toHaveAttribute("aria-current", "true");
    await tool(page, "Dimensions").click();
    await expect(tool(page, "Dimensions")).toHaveAttribute("aria-current", "true");
    await expect(tool(page, "Overview")).not.toHaveAttribute("aria-current", "true");
  });

  test("the chosen tool is remembered for the session after a reload", async ({ page }) => {
    await openProduction(page);
    await tool(page, "Layout draft").click();
    await page.reload();
    // The app restores the page it was on, and the tool comes back from the session as well.
    await expect(page.getByRole("heading", { name: "Production workspace" })).toBeVisible();
    await expect(tool(page, "Layout draft")).toHaveAttribute("aria-current", "true");
  });

  test("the tool strip sits above the content on a phone and nothing scrolls sideways", async ({ page }) => {
    await openProduction(page, SIZES.phone);
    const tools = await page.getByTestId("production-controls").boundingBox();
    const content = await page.locator(".studio-production-content").boundingBox();
    expect(tools.y + tools.height).toBeLessThanOrEqual(content.y + 1);
    for (const name of TOOLS) {
      await tool(page, name).click();
      expect(await noHorizontalScroll(page), name).toBe(true);
      expect(await smallTargets(page), name).toEqual([]);
    }
  });

  test("every tool keeps its targets at least 44 px high on the desktop", async ({ page }) => {
    await openProduction(page);
    for (const name of TOOLS) {
      await tool(page, name).click();
      expect(await smallTargets(page), name).toEqual([]);
    }
  });
});

test.describe("tool content", () => {
  test("overview: an empty history explains itself with one primary action", async ({ page }) => {
    await openProduction(page);
    await expect(page.getByText("0 jobs · 0 unique label keys in recorded history")).toBeVisible();
    await expect(page.getByText("No print jobs recorded yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open print queue & job history" })).toHaveCount(1);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("dimensions: a bad width is one inline alert, and clearing it clears the alert", async ({ page }) => {
    await openProduction(page);
    await tool(page, "Dimensions").click();
    await page.getByLabel("Width (mm)", { exact: true }).fill("0");
    await expect(page.getByRole("alert")).toHaveCount(1);
    await page.getByLabel("Width (mm)", { exact: true }).fill("55.5");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByTestId("custom-geometry-status")).toContainText("Geometry checks passed");
  });

  test("costs: an untouched form shows a hint and no alert, then problems once something is typed", async ({
    page,
  }) => {
    await openProduction(page);
    await tool(page, "Costs").click();
    await expect(
      page.getByText("Enter the labels you need, the pack details and your stock to see the cost.")
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.getByLabel("Labels needed", { exact: true }).fill("5");
    await expect(page.getByRole("alert")).toHaveCount(1);
  });

  test("verify: find is disabled until an asset tag is typed, and says why", async ({ page }) => {
    await openProduction(page);
    await tool(page, "Verify / lookup").click();
    const find = page.getByRole("button", { name: "Find label", exact: true });
    await expect(find).toBeDisabled();
    await expect(page.getByText("Type or scan an asset tag to look it up.")).toBeVisible();
    await page.getByLabel("Asset tag", { exact: true }).fill("CAM-FX3-01");
    await expect(find).toBeEnabled();
    await find.click();
    await expect(page.getByText("Not found")).toBeVisible();
    await expect(
      page.getByText("This item is in the library, but no printed label uses this asset tag yet.")
    ).toBeVisible();
  });

  test("placement: a disabled save names the reason beside it, and the form shows one busy region", async ({
    page,
  }) => {
    await openProduction(page);
    await tool(page, "Placement").click();
    await page
      .getByLabel("Equipment", { exact: true })
      .selectOption({ label: "Sony FX3 Cinema Line Camera Kit — CAM-FX3-01" });
    await page.getByLabel("Clear width (mm)").fill("55");
    await page.getByLabel("Clear height (mm)").fill("26");
    await page.getByLabel("vent", { exact: true }).check();
    await expect(page.getByText("Do not cover a protected area.")).toBeVisible();
    const save = page.getByRole("button", { name: "Save placement guide" });
    await expect(save).toBeDisabled();
    await expect(page.getByText("Resolve the advice in section 3 before saving.")).toBeVisible();
    await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
  });

  test("placement: the equipment filter narrows the list without hiding the chosen item", async ({ page }) => {
    await openProduction(page);
    await tool(page, "Placement").click();
    await page
      .getByLabel("Equipment", { exact: true })
      .selectOption({ label: "Sony FX3 Cinema Line Camera Kit — CAM-FX3-01" });
    await page.getByLabel("Filter equipment", { exact: true }).fill("zzz-no-such-item");
    // The placeholder plus the chosen item: the chosen item is never filtered out from under the form.
    await expect(page.getByLabel("Equipment", { exact: true }).locator("option")).toHaveCount(2);
    await expect(page.getByLabel("Placement instructions")).toBeVisible();
  });

  test("layout: the canvas is left of the inspector and each element is named once", async ({ page }) => {
    await openProduction(page);
    await tool(page, "Layout draft").click();
    const canvas = await page.getByTestId("draft-layout").boundingBox();
    const controls = await page.getByTestId("layout-draft-controls").boundingBox();
    expect(canvas.x + canvas.width).toBeLessThanOrEqual(controls.x + 1);
    await expect(page.getByRole("button", { name: "Select Logo" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Layout logo", exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Save new version", exact: true })).toBeDisabled();
  });

  test("layout: selected equipment queues editable artwork and preserves its real SKU in the sheet preview", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "babin_sticker_items",
        JSON.stringify([
          {
            id: "editable-test",
            name: "Test Camera",
            sku: "CAM-FX3-01",
            category: "Camera",
            quantity: 1,
            qr_url: "https://babinrentals.com/products/test-camera",
          },
        ])
      );
      localStorage.setItem("babin_sticker_queue", "[]");
    });
    await openProduction(page);
    await tool(page, "Layout draft").click();
    await page.getByLabel("Preview equipment (read only)").selectOption({ label: "Test Camera · CAM-FX3-01" });
    const proof = page.getByTestId("layout-artwork-proof");
    await expect(proof).toContainText("CAM-FX3-01");
    await page.getByRole("button", { name: "Queue editable artwork", exact: true }).click();
    await page
      .locator("nav")
      .getByRole("button", { name: /Print Queue/ })
      .click();
    const print = page.getByTestId("primary-print-button");
    await expect(print).toBeEnabled();
    await expect(print).toContainText("Print 1 Sticker");
    const artwork = page.getByTestId("print-preview-canvas").getByTestId("layout-artwork-proof");
    await expect(artwork).toHaveCount(1);
    await expect(artwork).toContainText("CAM-FX3-01");
    await expect(artwork).toContainText("Test Camera");
    await expect(artwork.locator('svg[aria-label="Scan QR"]')).toHaveCount(1);
  });

  test("layout: the code area is locked and says so", async ({ page }) => {
    await openProduction(page);
    await tool(page, "Layout draft").click();
    await page.getByRole("button", { name: "Select Code, locked" }).click();
    await expect(page.getByText(/Adjust the protected QR area using the position and size fields/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Unlock selected", exact: true })).toBeDisabled();
  });
});

// Calibration lives in App settings. The printer wizard must not save before its profiles load, must say why
// a save is blocked, and must answer Reset with an inline note when nothing has been saved (no browser confirm).
test.describe("calibration wizard", () => {
  test("the printer wizard explains a blocked save and asks nothing when there is nothing to reset", async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    // Hardware calibration lives at the end of the Printing tab of App settings.
    await page.getByRole("tab", { name: "Printing", exact: true }).click();
    const panel = page.getByRole("region", { name: "Printer calibration" });
    await panel.scrollIntoViewIfNeeded();
    await expect(panel.getByRole("button", { name: "Save or reset" })).toBeEnabled();
    await panel.getByRole("button", { name: "Save or reset" }).click();
    await expect(panel.getByRole("button", { name: "Save correction" })).toBeDisabled();
    await expect(panel.getByText("Type the measurements first (step 3).")).toBeVisible();
    await panel.getByRole("button", { name: "Reset to no correction" }).click();
    await expect(page.getByText("This profile has never been saved, so there is nothing to reset.")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Reset to no correction?" })).toHaveCount(0);
  });
});

// Acceptance for the next action (Skin transfer, SX-06): the tool's main action is in the first view without scrolling
// the page, and every tool keeps its targets and width at tablet and desktop sizes.
const PHONE_SHORT = { width: 375, height: 667 };
const inFirstView = (locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  });

test.describe("next action in the first view", () => {
  test("overview: the print queue action is in the first view on a 375 x 667 phone", async ({ page }) => {
    await openProduction(page, PHONE_SHORT);
    expect(await inFirstView(page.getByRole("button", { name: "Open print queue & job history" }))).toBe(true);
  });

  test("verify: Find label is in the first view on a 375 x 667 phone", async ({ page }) => {
    await openProduction(page, PHONE_SHORT);
    await tool(page, "Verify / lookup").click();
    expect(await inFirstView(page.getByRole("button", { name: "Find label", exact: true }))).toBe(true);
  });

  for (const [label, size] of [
    ["a 375 x 667 phone", PHONE_SHORT],
    ["a 1440 x 900 desktop", SIZES.desktop],
  ]) {
    test(`placement: once equipment is chosen, the save is in the first view on ${label}`, async ({ page }) => {
      await openProduction(page, size);
      await tool(page, "Placement").click();
      await page
        .getByLabel("Equipment", { exact: true })
        .selectOption({ label: "Sony FX3 Cinema Line Camera Kit — CAM-FX3-01" });
      const save = page.getByRole("button", { name: "Save placement guide" });
      await expect(save).toBeVisible();
      expect(await inFirstView(save)).toBe(true);
    });
  }

  test("every tool keeps its targets at least 44 px high on a tablet (820 x 1180)", async ({ page }) => {
    await openProduction(page, { width: 820, height: 1180 });
    for (const name of TOOLS) {
      await tool(page, name).click();
      expect(await smallTargets(page), name).toEqual([]);
    }
  });

  for (const width of [1024, 1280]) {
    test(`no tool scrolls the page sideways at ${width} px`, async ({ page }) => {
      await openProduction(page, { width, height: 800 });
      for (const name of TOOLS) {
        await tool(page, name).click();
        expect(await noHorizontalScroll(page), `${name} at ${width}`).toBe(true);
      }
    });
  }

  // Open item (measured on the lane branch, 2026-12-13): the layout draft's Save new version sits 900 to 1300 px down
  // the tool at these sizes. Moving it needs an owner decision about the layout order, so it stays a known gap.
  test.fixme("layout: Save new version is in the first view on a 375 x 667 phone", async ({ page }) => {
    await openProduction(page, PHONE_SHORT);
    await tool(page, "Layout draft").click();
    expect(await inFirstView(page.getByRole("button", { name: "Save new version", exact: true }))).toBe(true);
  });
});
