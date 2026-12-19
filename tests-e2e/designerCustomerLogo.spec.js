// Free Design: while a customer logo is set in Settings, the logo buttons that cannot change it are hidden.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });
const CUSTOMER_LOGO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="12"><rect width="40" height="12" fill="#D71920"/></svg>'
)}`;

// Opens the Free Designer with a customer logo (or none) saved in Settings, before the app loads.
async function openFreeDesigner(page, customLogo) {
  await page.addInitScript((logo) => {
    const key = "babin_sticker_settings";
    const current = JSON.parse(localStorage.getItem(key) || "{}");
    localStorage.setItem(key, JSON.stringify({ ...current, customLogo: logo }));
  }, customLogo);
  await page.goto("/");
  await nav(page, /Designer/).click();
  await page.getByTestId("designer-tab-free").click();
  await expect(page.getByTestId("free-designer-workspace")).toBeVisible();
}

test("with a customer logo set, the Brand Kit and Logos buttons that cannot change it are hidden", async ({ page }) => {
  await openFreeDesigner(page, CUSTOMER_LOGO);

  await page.getByRole("tab", { name: "Brand Kit" }).click();
  await expect(page.getByTestId("free-design-brand-kit")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Official Babin Rentals Logos" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Official Dark (on Paper)", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Official White (on Dark)", exact: true })).toHaveCount(0);

  await page.getByRole("tab", { name: "Variables & Batch" }).click();
  await expect(page.getByTestId("free-design-batch")).toBeVisible();
  await expect(page.getByRole("button", { name: "Replace in design", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Logos → Dark", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Logos → White", exact: true })).toHaveCount(0);
});

test("with no customer logo, the same buttons are shown", async ({ page }) => {
  await openFreeDesigner(page, null);

  await page.getByRole("tab", { name: "Brand Kit" }).click();
  await expect(page.getByRole("button", { name: "Official Dark (on Paper)", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Official White (on Dark)", exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Variables & Batch" }).click();
  await expect(page.getByRole("button", { name: "Logos → Dark", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Logos → White", exact: true })).toBeVisible();
});
