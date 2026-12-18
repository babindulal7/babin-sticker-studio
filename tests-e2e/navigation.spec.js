// ST-20 browser checks for navigation: the four destinations, the Print Queue tabs (Queue, Job history and Verify),
// the Alt+digit page shortcuts, Ctrl+, for settings, and focus moving to the page when it changes.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });
const tab = (page, name) => page.getByRole("tab", { name, exact: true });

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

test("Alt+1 to Alt+4 switch the four destinations in order, and Alt+5 does nothing", async ({ page }) => {
  await openApp(page);
  await page.locator("#page-title").click();
  const expected = ["Library", "Designer", "Print Queue", "Production"];
  for (let i = 0; i < expected.length; i += 1) {
    await page.keyboard.press(`Alt+${i + 1}`);
    await expect(page.locator("h1#page-title")).toHaveText(expected[i]);
  }
  await page.keyboard.press("Alt+5");
  await expect(page.locator("h1#page-title")).toHaveText("Production");
});

test("changing page moves focus to the page, not the header", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await expect(page.locator("main")).toBeFocused();
});

test("the Job history tab focuses its closed section, and opening it shows the history", async ({ page }) => {
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await tab(page, "Job history").click();
  await expect(nav(page, /Print Queue/)).toHaveAttribute("aria-current", "page");
  await expect(tab(page, "Job history")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#job-history")).toBeVisible();
  await expect(page.locator("#job-history-title")).toBeVisible();
  await expect(page.locator("#job-history-title")).toBeFocused();
  // The section is closed when its tab opens, so the job list stays hidden until the summary opens it.
  await expect(page.getByText("No job has been printed or exported yet.")).toBeHidden();
  await page.locator("#job-history-title").click();
  await expect(page.getByText("No job has been printed or exported yet.")).toBeVisible();
});

test("Verify says so when no print job with labels is queued", async ({ page }) => {
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await tab(page, "Verify").click();
  await expect(tab(page, "Verify")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("The scan check appears once a print job with labels is queued.")).toBeVisible();
  await expect(page.locator("#scan-input")).toHaveCount(0);
});

test("Verify finds a printed label by its asset tag, even with an empty queue", async ({ page }) => {
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await tab(page, "Verify").click();
  const lookup = page.getByTestId("label-lookup");
  const find = lookup.getByRole("button", { name: "Find label", exact: true });
  await expect(find).toBeDisabled();
  await expect(lookup.getByText("Type or scan an asset tag to look it up.")).toBeVisible();
  await lookup.getByLabel("Asset tag", { exact: true }).fill("CAM-FX3-01");
  await expect(find).toBeEnabled();
  await find.click();
  await expect(lookup.getByText("Not found")).toBeVisible();
  await expect(
    lookup.getByText("This item is in the library, but no printed label uses this asset tag yet.")
  ).toBeVisible();
  // The result is still there after a look at another tab.
  await tab(page, "Queue").click();
  await expect(lookup).toBeHidden();
  await tab(page, "Verify").click();
  await expect(lookup.getByText("Not found")).toBeVisible();
});

test("each Print Queue tab opens at its top on a phone, wherever the last one was scrolled", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await nav(page, /Print Queue/).click();
  const area = page.getByTestId("print-scroll-area");
  await area.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  expect(await area.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await tab(page, "Verify").click();
  await expect(page.locator("#label-lookup-title")).toBeInViewport({ ratio: 1 });
  expect(await area.evaluate((el) => el.scrollTop)).toBe(0);
});

test("with no job to check, Find label is in the first view of Verify on a 375 x 667 phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await tab(page, "Verify").click();
  await expect(page.getByRole("button", { name: "Find label", exact: true })).toBeInViewport({ ratio: 1 });
});

test("a session that remembers the old Verify tool opens Production on its overview", async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem("bsa.ui.production", "verify"));
  await openApp(page);
  await nav(page, /Production/).click();
  await expect(page.getByRole("heading", { name: "Recorded production totals" })).toBeVisible();
});

test("Import opens from the Library, keeps Library marked, and Library leads back", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("library-content").getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.locator("h1#page-title")).toHaveText("Import");
  await expect(nav(page, /Library/)).toHaveAttribute("aria-current", "page");
  await nav(page, /Library/).click();
  await expect(page.locator("h1#page-title")).toHaveText("Library");
});

test("a normal visit to the print page does not show the job history", async ({ page }) => {
  await openApp(page);
  await nav(page, /Print Queue/).click();
  await tab(page, "Job history").click();
  await nav(page, /Library/).click();
  await nav(page, /Print Queue/).click();
  await expect(tab(page, "Queue")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#job-history")).toBeHidden();
});

test("Ctrl+, opens App Settings, and the page shortcuts are ignored while it is open", async ({ page }) => {
  await openApp(page);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+,");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Alt+4");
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
