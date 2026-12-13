// ST-20 browser checks for navigation: the header's Job history and Verify entries, the Alt+digit page shortcuts,
// Ctrl+, for settings, and focus moving to the page when it changes.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

async function openApp(page) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
}

test("Alt+2 switches to the Designer page and marks it current", async ({ page }) => {
  await openApp(page);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Alt+2");
  await expect(nav(page, /Designer/)).toHaveAttribute("aria-current", "page");
});

test("changing page moves focus to the page, not the header", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await expect(page.locator("main")).toBeFocused();
});

test("the Job history entry opens the print page with the job history expanded", async ({ page }) => {
  await openApp(page);
  await nav(page, /Job history/).click();
  await expect(nav(page, /Print Queue/)).toHaveAttribute("aria-current", "page");
  await expect(page.locator("details#job-history")).toHaveJSProperty("open", true);
  await expect(page.locator("details#job-history > summary")).toBeFocused();
});

test("Verify says so when no print job with labels is queued", async ({ page }) => {
  await openApp(page);
  await nav(page, /Verify/).click();
  const hint = page.getByText("The scan check appears once a print job with labels is queued.");
  await expect(hint).toBeVisible();
  await expect(page.locator(".app-toast-info")).toHaveCount(1);
  // A hint, not an error: it goes away by itself.
  await expect(hint).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("details#scan-check")).toHaveCount(0);
});

test("a normal visit to the print page does not reopen the job history", async ({ page }) => {
  await openApp(page);
  await nav(page, /Job history/).click();
  await nav(page, /Library/).click();
  await nav(page, /Print Queue/).click();
  await expect(page.locator("details#job-history")).toHaveJSProperty("open", false);
});

test("Ctrl+, opens App Settings, and the page shortcuts are ignored while it is open", async ({ page }) => {
  await openApp(page);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+,");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Alt+5");
  await expect(nav(page, /Production/)).not.toHaveAttribute("aria-current", "page");
});

test("Alt+digit does not switch pages while a text field has focus", async ({ page }) => {
  await openApp(page);
  const field = page.getByRole("textbox").first();
  await field.focus();
  await page.keyboard.press("Alt+2");
  await expect(nav(page, /Designer/)).not.toHaveAttribute("aria-current", "page");
  await expect(field).toBeFocused();
});

test("page and settings shortcuts are ignored while the item dialog is open", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Add Item" }).click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByRole("textbox").first();
  await name.fill("Unsaved draft");
  // A button, not a text field: the text-field rule alone would not stop the shortcut here.
  await dialog.getByRole("button", { name: "Cancel" }).focus();

  await page.keyboard.press("Alt+2");
  await page.keyboard.press("Control+,");

  await expect(nav(page, /Library/)).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(name).toHaveValue("Unsaved draft");
});

test("Ctrl+/ does not open Quick Search over the item dialog", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Add Item" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel" }).focus();

  await page.keyboard.press("Control+/");

  await expect(page.getByRole("dialog")).toHaveCount(1);
});
