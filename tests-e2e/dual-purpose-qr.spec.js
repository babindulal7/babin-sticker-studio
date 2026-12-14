import { test, expect } from "@playwright/test";

test.describe("Dual-purpose QR workflows (QR-02, QR-03, QR-04)", () => {
  test("Designer QR section verifies real QR decode and switches modes", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Designer" }).first().click();

    const qrSection = page.getByTestId("qr-settings-section");
    await expect(qrSection).toBeVisible();
    await expect(page.getByTestId("qr-unverified-resolver-alert")).toBeVisible();

    await page.getByTestId("qr-verify-decode").click();
    await expect(page.getByTestId("qr-verify-result")).toContainText("Verified:");

    // Switch to SKU only (legacy compatibility)
    await qrSection.getByLabel("QR mode").selectOption("sku-only");
    await expect(page.getByTestId("qr-encoded-payload")).toContainText("CAM-FX3-01");
    await page.getByTestId("qr-verify-decode").click();
    await expect(page.getByTestId("qr-verify-result")).toContainText("Verified:");
  });

  test("Library Scan QR modal resolves assigned token URL and rejects hostile origins", async ({ page }) => {
    await page.goto("/");

    // Assign permanent QR links via More menu (idempotent)
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: /Assign permanent QR links/i }).click();

    // Open Scan QR modal
    await page.getByTestId("library-scan-qr").click();
    const scanInput = page.getByTestId("qr-scan-input");
    await expect(scanInput).toBeVisible();

    // Legacy raw SKU scan resolves and shows both SKU and Link
    await scanInput.fill("CAM-FX3-01");
    await scanInput.press("Enter");
    await expect(page.getByTestId("qr-scan-status")).toHaveText("Resolved");
    await expect(page.getByTestId("qr-scan-sku")).toHaveText("CAM-FX3-01");
    await expect(page.getByTestId("qr-scan-url")).toContainText("https://babinrentals.com/e/");

    // Hostile origin is rejected cleanly
    await scanInput.fill("https://babinrentals.com.evil.com/e/7Kp4mN9xQ2aB");
    await scanInput.press("Enter");
    await expect(page.getByTestId("qr-scan-status")).toHaveText("Invalid / blocked");
  });
});
