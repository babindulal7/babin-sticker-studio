import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// ST-C01 / ST-R06C: a manual label is made from typed text, with no Library item behind it. A numbered series keeps
// its leading zeros (custom designer test CDT-3), the queue gets exactly the requested labels, and the Library is
// left as it was.
test("designer makes a numbered manual label series without touching the Library", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  const libraryRows = await page.locator("tbody tr").count();
  await nav(page, /Designer/).click();

  const controls = page.getByTestId("designer-controls");
  await controls.getByRole("button", { name: "Manual label" }).click();
  const form = controls.getByTestId("manual-label-form");
  await expect(form).toBeVisible();
  const queueButton = page.getByRole("button", { name: /to Print Queue/ });

  // Nothing typed yet: the label cannot be queued, and the reasons are shown.
  await expect(queueButton).toBeDisabled();
  await expect(form.getByTestId("manual-label-problems")).toContainText("Type the label text.");

  await form.getByLabel("Label text").fill("Lens case");
  await form.getByLabel("Corner word (optional)").fill("Case");

  // A Library SKU is refused, so a scan can never mistake the label for gear.
  await form.getByLabel("Code (in the QR or barcode)").fill("CAM-FX3-01");
  await expect(form.getByTestId("manual-label-problems")).toContainText("already the SKU of");
  await expect(queueButton).toBeDisabled();

  await form.getByLabel("Code (in the QR or barcode)").fill("BR-0007");
  await expect(form.getByTestId("manual-label-problems")).toHaveCount(0);

  // The preview draws the typed text and corner word.
  const preview = page.getByTestId("designer-preview-canvas");
  await expect(preview).toContainText("Lens case");
  await expect(preview).toContainText("CASE");

  await controls.getByLabel("Sticker quantity").fill("4");
  await controls.getByLabel("Number each copy").check();
  await expect(controls).toContainText("BR-0007 → BR-0010");

  await expect(queueButton).toHaveText(/Add 4 to Print Queue/);
  await queueButton.click();

  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 4 Stickers/ })).toBeVisible();
  await expect(page.getByText("BR-0007 → BR-0010")).toBeVisible();

  // Nothing was added to the Library.
  await nav(page, /Library/).click();
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(libraryRows);
  await expect(page.getByText("BR-0007")).toHaveCount(0);
  expect(errors).toEqual([]);
});
