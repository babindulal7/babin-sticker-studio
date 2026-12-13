import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// Print Now is recorded in the job history. A dialog that is cancelled counts nothing. A print that was sent waits as
// unknown until the operator confirms its result, and Print Now never sends the same labels again on its own.
test("Print Now is recorded: a cancelled print counts nothing, a sent print waits as unknown", async ({ page }) => {
  await page.addInitScript(() => {
    window.__printCalls = [];
    window.desktopPrint = {
      isElectron: true,
      printHtml: async (payload) => {
        window.__printCalls.push(payload);
        return window.__printCalls.length === 1 ? { ok: true, cancelled: true } : { ok: true };
      },
    };
  });
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await nav(page, /Designer/).click();

  const printNow = page.getByRole("button", { name: /^Print Now \(/ });
  await printNow.click();
  await expect.poll(() => page.evaluate(() => window.__printCalls.length)).toBe(1);
  await expect(page.getByText("Print cancelled. Nothing was counted.")).toBeVisible();

  await printNow.click();
  await expect.poll(() => page.evaluate(() => window.__printCalls.length)).toBe(2);
  await expect(page.getByText(/Confirm them in Job history once they are out/)).toBeVisible();

  await nav(page, /Print Queue/).click();
  await expect(page.getByText(/1 label sent to the printer, unknown until confirmed/)).toBeVisible();
});
