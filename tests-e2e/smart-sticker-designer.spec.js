import { test, expect } from "@playwright/test";

test.describe("Smart Sticker Proof interactive browser acceptance (AG-03, AG-08, AG-09)", () => {
  test("exercises branding mode, sequential numbering, keyboard nudges, versioned presets, and mixed batch proof", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
    await page.locator("nav").getByRole("button", { name: "Production" }).click();
    await page.getByRole("button", { name: "Dimensions", exact: true }).click();

    const section = page.getByRole("region", { name: "Smart sticker design proof" });
    await expect(section).toBeVisible();

    // Switch to Branding / Logo only mode
    await section.getByLabel(/Smart design mode/i).selectOption("branding");
    await section.getByRole("button", { name: "50 × 20 mm" }).click();
    await section.getByLabel("Optional text").fill("BABIN RENTALS");
    await section.getByLabel("Optional number").fill("BR-009");
    await section.getByLabel("Sequential numbering preview").check();
    await section.getByLabel("Sequence offset (0 = first label)").fill("1");
    await expect(section.getByText("BR-010")).toBeVisible();

    // Keyboard nudge & reset
    const logoLayer = section.locator('[data-smart-layer="logo"]');
    await expect(logoLayer).toBeVisible();
    const beforeBox = await logoLayer.boundingBox();
    await logoLayer.focus();
    await page.keyboard.press("ArrowRight");
    const afterBox = await logoLayer.boundingBox();
    expect(afterBox.x).toBeGreaterThan(beforeBox.x);
    await section.getByRole("button", { name: "Reset automatic layout" }).click();

    // Save, reload, update, export, delete, import preset
    await section.getByLabel("New design name").fill("Browser Branding 50x20");
    await section.getByRole("button", { name: "Save as new design" }).click();
    await expect(section.getByText("Design preset saved.")).toBeVisible();

    await section.getByLabel("Saved proof designs").selectOption("Browser Branding 50x20");
    await expect(section.getByText('Loaded "Browser Branding 50x20" (v1).')).toBeVisible();

    await section.getByRole("button", { name: "Update Browser Branding 50x20" }).click();
    await expect(section.getByText('Updated "Browser Branding 50x20" (v2).')).toBeVisible();

    // Mixed-size batch proof
    await section.getByLabel("Copies", { exact: true }).fill("3");
    await section.getByRole("button", { name: "Add current design to proof" }).click();
    await section.getByRole("button", { name: "40 × 40 mm" }).click();
    await section.getByLabel("Copies", { exact: true }).fill("2");
    await section.getByRole("button", { name: "Add current design to proof" }).click();
    await expect(section.getByText(/Preflight passed · 5\/5 placed/)).toBeVisible();

    // Responsive mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(section).toBeVisible();
  });
});
