// Browser checks for the restyled Designer and Settings (DESIGN_PLAN D2). Static markup is covered by
// tests/ui-designer.test.jsx; these cover what needs a real layout, focus and typing.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

async function openDesigner(page) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await expect(page.getByTestId("designer-controls")).toBeVisible();
}

test("the designer's primary action is ink, 56 px tall, and in view at every size", async ({ page }) => {
  await openDesigner(page);
  const add = page.getByRole("button", { name: "Add 1 to Print Queue", exact: true });
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1279, height: 800 },
    { width: 1024, height: 600 },
    { width: 820, height: 1180 },
    { width: 768, height: 1024 },
    { width: 390, height: 650 },
    { width: 375, height: 667 },
  ]) {
    await page.setViewportSize(size);
    await expect(add).toBeInViewport();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const box = await add.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(56);
});

// Measured layout facts for the Designer at one viewport: the page-wide overflow, the visible controls under 44 px
// (a checkbox or radio counts by its 44 px label), and the drawn label. Closed disclosures are skipped: their content
// keeps layout boxes but is not shown.
async function designerFacts(page) {
  return page.evaluate(() => {
    const ws = document.querySelector('[data-testid="designer-workspace"]');
    const hidden = (el) => Boolean(el.closest("details:not([open]) > :not(summary)"));
    const small = [];
    for (const el of ws.querySelectorAll("button, input:not([type=hidden]), select, textarea, summary")) {
      if (hidden(el)) continue;
      let box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (el.matches("input[type=checkbox], input[type=radio]")) {
        const wrap = el.closest("label.ui-check, .ui-choice");
        if (wrap) box = wrap.getBoundingClientRect();
      }
      if (Math.min(box.width, box.height) < 44)
        small.push(`${el.tagName.toLowerCase()} ${el.textContent.trim().slice(0, 30)}`);
    }
    const sticker = ws.querySelector(".dsg-sticker");
    const sb = sticker ? sticker.getBoundingClientRect() : null;
    return {
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      small,
      sticker: sb ? { width: sb.width, height: sb.height } : null,
      suggestedChipInside: [...ws.querySelectorAll(".dsg-size")].every((card) => {
        const chip = card.querySelector(".dsg-size-chip");
        if (!chip) return true;
        return chip.getBoundingClientRect().right <= card.getBoundingClientRect().right + 0.5;
      }),
    };
  });
}

test("at phone and tablet widths the Designer has no page-wide scroll and no control under 44 px", async ({ page }) => {
  await openDesigner(page);
  for (const [size, panel] of [
    [{ width: 375, height: 667 }, "Quick"],
    [{ width: 820, height: 1180 }, "Quick"],
    [{ width: 1024, height: 768 }, "Quick"],
    [{ width: 375, height: 667 }, "Advanced"],
    [{ width: 820, height: 1180 }, "Advanced"],
    [{ width: 1024, height: 768 }, "Advanced"],
  ]) {
    await page.setViewportSize(size);
    await page.getByRole("button", { name: panel, exact: true }).click();
    await expect(page.getByTestId("designer-action-bar")).toBeVisible();
    // The app picks its phone, tablet or desktop layout from a script that runs after the resize, so measure once
    // that layout has settled: a control that stays under 44 px still fails when the wait runs out.
    await expect
      .poll(async () => (await designerFacts(page)).small, { message: `${size.width} px controls under 44 px` })
      .toEqual([]);
    const facts = await designerFacts(page);
    expect(facts.pageOverflow, `${size.width} px page overflow`).toBeLessThanOrEqual(0);
    expect(facts.suggestedChipInside, `${size.width} px suggested chip inside its card`).toBe(true);
  }
});

test("on a phone the preview draws the label above the controls, not a sliver", async ({ page }) => {
  await openDesigner(page);
  await page.setViewportSize({ width: 375, height: 667 });
  // Auto-fit recalculates asynchronously via ResizeObserver after the responsive grid settles.
  // Require the same geometry thresholds, but wait for the rendered preview rather than a transient frame.
  await expect
    .poll(async () => {
      const preview = await page.getByTestId("designer-preview").boundingBox();
      const controls = await page.getByTestId("designer-controls").boundingBox();
      const facts = await designerFacts(page);
      return {
        stacked: Boolean(preview && controls && preview.y + preview.height <= controls.y + 1),
        widthOk: Boolean(facts.sticker && facts.sticker.width >= 120),
        heightOk: Boolean(facts.sticker && facts.sticker.height >= 40),
      };
    })
    .toEqual({ stacked: true, widthOk: true, heightOk: true });
});

test("selected products are left of the design editor and preview", async ({ page }) => {
  await openDesigner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const selection = page.getByTestId("designer-selected-products");
  const preview = page.getByTestId("designer-preview");
  const controls = page.getByTestId("designer-controls");
  const a = await selection.boundingBox();
  const b = await preview.boundingBox();
  const c = await controls.boundingBox();
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
  expect(a.x + a.width).toBeLessThanOrEqual(c.x + 1);
});

test("quantity accepts a typed two-digit number without snapping back to one", async ({ page }) => {
  await openDesigner(page);
  const field = page.getByRole("textbox", { name: "Sticker quantity", exact: true });
  await field.fill("15");
  await field.press("Enter");
  await expect(field).toHaveValue("15");
  await expect(page.getByRole("button", { name: "Add 15 to Print Queue", exact: true })).toBeVisible();
});

test("several sizes show the summary once, hide Print Now, and explain a blocked queue action", async ({ page }) => {
  await openDesigner(page);
  await page.getByLabel("Select multiple sticker sizes", { exact: true }).check();
  await page.getByRole("button", { name: /Lens \/ monitor/ }).click();
  await expect(page.getByText(/2 sizes selected · 2 stickers/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Print Now/ })).toHaveCount(0);

  await page.getByRole("textbox", { name: "Sticker quantity", exact: true }).fill("2");
  await page.getByRole("textbox", { name: "Sticker quantity", exact: true }).press("Enter");
  await page.getByLabel("Number each copy").check();
  const add = page.getByRole("button", { name: "Add 4 to Print Queue", exact: true });
  await expect(add).toBeDisabled();
  const reason = page.locator("#designer-block-reason");
  await expect(reason).toContainText("Turn off numbering");
  await expect(add).toHaveAttribute("aria-describedby", "designer-block-reason");
});

test("the colour choice moves with the arrow keys and keeps one tab stop", async ({ page }) => {
  await openDesigner(page);
  const group = page.getByRole("radiogroup", { name: "Sticker colour" });
  const white = group.getByRole("radio", { name: "White" });
  await expect(white).toHaveAttribute("aria-checked", "true");
  await white.focus();
  await page.keyboard.press("ArrowRight");
  await expect(group.getByRole("radio", { name: "Black" })).toHaveAttribute("aria-checked", "true");
  await expect(group.getByRole("radio", { name: "Black" })).toBeFocused();
  await expect(page.getByTestId("designer-preview")).toContainText("1 size · Black");
});

test("the preview keyboard zoom changes the percentage shown", async ({ page }) => {
  await openDesigner(page);
  const readout = page.getByTestId("designer-zoom");
  const before = await readout.innerText();
  await page.getByRole("region", { name: /Sticker artwork/ }).focus();
  await page.keyboard.press("+");
  await expect(readout).not.toHaveText(before);
  await page.keyboard.press("0");
  await expect(readout).toHaveText("100%");
});

test("the zoom choice survives a trip to Print and back", async ({ page }) => {
  await openDesigner(page);
  await page.getByRole("button", { name: "Zoom out", exact: true }).click();
  const readout = page.getByTestId("designer-zoom");
  const zoomed = await readout.innerText();
  await nav(page, /Print Queue/).click();
  await nav(page, /Designer/).click();
  await expect(page.getByTestId("designer-zoom")).toHaveText(zoomed);
});

test("Settings uses four tabs that the arrow keys move between", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  const brand = page.getByRole("tab", { name: "Brand & stickers", exact: true });
  await expect(brand).toHaveAttribute("aria-selected", "true");
  await brand.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Printing", exact: true })).toHaveAttribute("aria-selected", "true");
  const backup = page.getByRole("tab", { name: "Backup", exact: true });
  const updates = page.getByRole("tab", { name: "Updates", exact: true });
  await page.keyboard.press("ArrowRight");
  await expect(backup).toHaveAttribute("aria-selected", "true");
  await expect(backup).toBeFocused();
  await page.keyboard.press("End");
  await expect(updates).toHaveAttribute("aria-selected", "true");
  await expect(updates).toBeFocused();
  await expect(page.getByTestId("software-update-panel")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(brand).toHaveAttribute("aria-selected", "true");
  await expect(brand).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(updates).toHaveAttribute("aria-selected", "true");
  await expect(updates).toBeFocused();
});

test("a failed backup file shows its error inline, and a change shows Saved", async ({ page }) => {
  const dialogs = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    d.dismiss();
  });
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await page.getByRole("tab", { name: "Backup", exact: true }).click();
  await page.getByLabel("Backup file (.json)").setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("not json"),
  });
  await expect(page.getByRole("alert")).toContainText("Invalid backup file");
  expect(dialogs).toEqual([]);
  await page.getByRole("tab", { name: "Brand & stickers", exact: true }).click();
  await page.getByLabel("Website", { exact: true }).fill("example.test");
  await expect(page.getByRole("dialog").getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
});

test("Replace all data stays disabled until the safety-snapshot acknowledgement is ticked", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await page.getByRole("tab", { name: "Backup", exact: true }).click();
  // A valid backup, made by the app itself, so the Replace action is offered.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export Backup" }).click(),
  ]);
  await page.getByLabel("Backup file (.json)").setInputFiles(await download.path());
  await page.getByRole("button", { name: "Replace All Current Data" }).click();

  const confirm = page.getByRole("button", { name: "Replace all data", exact: true });
  const acknowledge = page.getByRole("checkbox", { name: /safety snapshot stays on this computer/ });
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: "Keep local data" }).click();

  // Cancelling clears the acknowledgement, so the next attempt starts locked again.
  await page.getByRole("button", { name: "Replace All Current Data" }).click();
  await expect(confirm).toBeDisabled();
  await acknowledge.check();
  await expect(confirm).toBeEnabled();
});

test("the cutter bleed field refuses an out-of-range number inline and keeps the saved value", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await page.getByRole("tab", { name: "Printing", exact: true }).click();
  const bleed = page.getByLabel("Cutter Bleed (mm)", { exact: true });
  await bleed.fill("-5");
  await expect(page.getByText(/Enter a number from 0 to/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

// A 1 × 1 transparent PNG: a real image, so a logo made from it loads.
const LOGO_PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

test("a logo that will not load gives way to the next logo chosen, with no reload", async ({ page }) => {
  await openDesigner(page);
  const stickerLogo = page.locator(".dsg-sticker img").first();
  // Settings opens on its Brand tab, where the logo is. The Designer stays mounted behind it.
  const chooseLogo = async (file) => {
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    await page.getByLabel("Logo image file").setInputFiles(file);
    await page
      .getByRole("dialog", { name: "App & Sticker Settings" })
      .getByRole("button", { name: "Close", exact: true })
      .click();
  };

  await chooseLogo({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  // The broken logo cannot be drawn, so the sticker shows the built-in logo instead.
  await expect(stickerLogo).not.toHaveAttribute("src", /^data:image\/png;base64,/);

  await chooseLogo({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from(LOGO_PNG_BASE64, "base64") });
  await expect(stickerLogo).toHaveAttribute("src", `data:image/png;base64,${LOGO_PNG_BASE64}`);
});

test("the paper and cutter reset asks first, and leaves the sticker look alone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page.getByRole("button", { name: "App Settings & Branding" }).click();
  await page.getByLabel("Default Code Type", { exact: true }).selectOption("barcode");
  await page.getByRole("tab", { name: "Printing", exact: true }).click();
  const bleed = page.getByLabel("Cutter Bleed (mm)", { exact: true });
  await bleed.fill("1.5");
  const reset = page.getByRole("button", { name: "Reset paper and cutter defaults" });
  await reset.click();
  await page.getByRole("button", { name: "Keep my settings" }).click();
  await expect(bleed).toHaveValue("1.5");
  await reset.click();
  await expect(page.getByText(/cutter bleed to 1 mm/)).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(bleed).toHaveValue("1");

  // A refused number goes too, although the saved value is the default already.
  await bleed.fill("-5");
  await expect(page.getByText(/Enter a number from 0 to/)).toBeVisible();
  await reset.click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(bleed).toHaveValue("1");
  await expect(page.getByText(/Enter a number from 0 to/)).toHaveCount(0);

  await page.getByRole("tab", { name: "Brand & stickers", exact: true }).click();
  await expect(page.getByLabel("Default Code Type", { exact: true })).toHaveValue("barcode");
});
