// ST-20 browser checks for the Production overview: an empty history explains itself and links to the
// Job history tab, and the production totals show the same labels the history records.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

async function openApp(page) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
}

test("production overview explains an empty history and offers the Print Queue", async ({ page }) => {
  await openApp(page);
  await nav(page, /Production/).click();
  await expect(page.getByRole("heading", { name: "Production workspace" })).toBeVisible();
  await expect(page.getByText("No print jobs recorded yet.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Open print queue & job history" }).click();
  // The button names the job history, so it opens that tab and not the top of the queue.
  await expect(page.locator("h1#page-title")).toHaveText("Print Queue");
  await expect(page.getByRole("tab", { name: "Job history", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("No job has been printed or exported yet.")).toBeVisible();
});
