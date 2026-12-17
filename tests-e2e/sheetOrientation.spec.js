// ST-C09 print setup in the browser: a landscape sheet is previewed turned round and the print dialog is asked for
// landscape; a vinyl cutter sheet cannot be landscape yet; a partly used sheet starts at the square given; a thermal
// roll keeps its print resolution in its stock; and Actual size draws the page at its printed size.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// Queues one sample item from the Library, the way the smoke tests do, and opens the Print Queue.
async function queueOneLabel(page) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByRole("button", { name: /Add 1 to Print Queue/ }).click();
  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 1 Stickers/ })).toBeVisible();
}

// The sheet drawn in the preview: the first box inside the preview canvas.
const previewSheet = (page) => page.getByTestId("print-preview-canvas").locator("xpath=./div").first();

test("a landscape sheet is previewed turned round, at actual size, and printed with the dialog set to landscape", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__printCalls = [];
    window.desktopPrint = {
      isElectron: true,
      printHtml: async (payload) => {
        window.__printCalls.push(payload);
        return { ok: true };
      },
    };
  });
  await queueOneLabel(page);
  await page.getByLabel("Sheet Orientation").selectOption("landscape");

  const sheet = previewSheet(page);
  const turned = await sheet.boundingBox();
  expect(turned.width).toBeGreaterThan(turned.height);

  await page.getByRole("button", { name: "Actual size", exact: true }).click();
  await expect(page.getByTestId("print-zoom")).toHaveText("100%");
  const actual = await sheet.boundingBox();
  // A landscape A4 sheet is 297 mm wide; the preview draws a millimetre at 3.78 px at actual size.
  expect(Math.abs(actual.width - 297 * 3.78)).toBeLessThan(1);
  expect(Math.abs(actual.height - 210 * 3.78)).toBeLessThan(1);

  await page.getByTestId("primary-print-button").click();
  await expect.poll(() => page.evaluate(() => window.__printCalls.length)).toBe(1);
  const payload = await page.evaluate(() => window.__printCalls[0]);
  expect(payload.landscape).toBe(true);
  expect(payload.html).toContain("size: 297mm 210mm");
});

test("a portrait sheet sends the same print request it always did", async ({ page }) => {
  await page.addInitScript(() => {
    window.__printCalls = [];
    window.desktopPrint = {
      isElectron: true,
      printHtml: async (payload) => {
        window.__printCalls.push(payload);
        return { ok: true, cancelled: true };
      },
    };
  });
  await queueOneLabel(page);
  await expect(page.getByLabel("Sheet Orientation")).toHaveValue("portrait");
  await page.getByTestId("primary-print-button").click();
  await expect.poll(() => page.evaluate(() => window.__printCalls.length)).toBe(1);
  const payload = await page.evaluate(() => window.__printCalls[0]);
  expect(payload).not.toHaveProperty("landscape");
  expect(payload.html).toContain("size: 210mm 297mm");
});

test("a landscape sheet with vinyl cutter marks is blocked until it is portrait or the marks are off", async ({
  page,
}) => {
  await queueOneLabel(page);
  await page.getByLabel("Sheet Orientation").selectOption("landscape");
  await page.getByRole("button", { name: /Vinyl cutter sheet: marks OFF/ }).click();
  await expect(page.getByTestId("primary-print-button")).toBeDisabled();
  await expect(page.getByTestId("print-block-reason")).toContainText(
    "Landscape sheets cannot use vinyl cutter marks yet"
  );
  await page.getByLabel("Sheet Orientation").selectOption("portrait");
  await expect(page.getByTestId("primary-print-button")).toBeEnabled();
});

test("a partly used landscape sheet starts printing at the square given", async ({ page }) => {
  await queueOneLabel(page);
  await page.getByLabel("Sheet Orientation").selectOption("landscape");
  await page.getByLabel("First sheet is partly used").check();

  await page.getByLabel("Start row").fill("2");
  await page.getByLabel("Start column").fill("3");
  await page.getByRole("button", { name: "Mark squares before this as used" }).click();
  // A landscape sheet is 20 squares across: row 2, column 3 has the 20 squares of row 1 and two more before it.
  const used = page.getByRole("group", { name: "Used areas of the sheet" }).getByRole("button", { pressed: true });
  await expect(used).toHaveCount(22);

  await page.getByLabel("Start column").fill("30");
  await page.getByRole("button", { name: "Mark squares before this as used" }).click();
  await expect(page.getByText("Column must be a whole number from 1 to 20.")).toBeVisible();
  await expect(used).toHaveCount(22);
});

test("a thermal roll keeps its print resolution in its stock profile, and a roll says how it prints", async ({
  page,
}) => {
  await queueOneLabel(page);
  await page.getByLabel("Paper Format").selectOption("Roll");
  await expect(page.getByTestId("roll-fallback-notice")).toBeVisible();

  await page.getByText("Edit this stock profile").click();
  await page.getByLabel("Print resolution, dpi").fill("300");
  await page.getByRole("button", { name: "Save changes" }).click();
  // The queue summary repeats the description behind a "Stock:" label, so the match is exact.
  await expect(page.getByText("Thermal roll, continuous. Any label width. 300 dpi.", { exact: true })).toBeVisible();

  await page.getByLabel("Print resolution, dpi").fill("1000");
  await page.getByRole("button", { name: "Save changes" }).click();
  // The message sits on the field it is about, as the margin and gap messages do, and the summary names the field.
  const dpi = page.getByLabel("Print resolution, dpi");
  const message = "Print resolution must be a whole number of dpi from 150 to 600, or blank when it is not known.";
  await expect(dpi).toHaveAttribute("aria-invalid", "true");
  await expect(dpi).toHaveAccessibleDescription(message);
  await expect(page.getByText(message, { exact: true })).toBeVisible();
  await expect(page.locator(".prt-problems")).toContainText("Print resolution:");
});

test("on a phone, Actual size still draws the sheet at its printed size", async ({ page }) => {
  await queueOneLabel(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Actual size", exact: true }).click();
  // A4 portrait is 210 mm wide. Actual size measures it at 210 x 3.7795 px even on a phone, which otherwise shows the page at 45%.
  const sheet = await previewSheet(page).boundingBox();
  expect(Math.abs(sheet.width - 210 * 3.7795)).toBeLessThan(1);
});
