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
  await page
    .getByRole("group", { name: "Sticker designer tabs" })
    .getByRole("button", { name: "Other Stickers" })
    .click();
  const form = controls.getByTestId("manual-label-form");
  await expect(form).toBeVisible();
  const queueButton = page.getByRole("button", { name: /to Print Queue/ });

  // Nothing typed yet: the label cannot be queued, and the reasons are shown.
  await expect(queueButton).toBeDisabled();
  await expect(form.getByRole("alert")).toContainText("Type the label text.");

  await form.getByLabel("Label text").fill("Lens case");
  await form.getByLabel("Corner word (optional)").fill("Case");

  // A Library SKU is refused, so a scan can never mistake the label for gear.
  await form.getByLabel("Code", { exact: true }).fill("CAM-FX3-01");
  await expect(form.getByRole("alert")).toContainText("already the SKU of");
  await expect(queueButton).toBeDisabled();

  await form.getByLabel("Code", { exact: true }).fill("BR-0007");
  await expect(form.getByRole("alert")).toHaveCount(0);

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

// ST-C07 for manual labels: a typed label can be saved, survives a reload, fills the form again with its size, and
// can be removed. Saving never adds it to the Library.
test("designer saves a manual label and fills it in again after a reload", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await nav(page, /Designer/).click();

  const controls = page.getByTestId("designer-controls");
  await page
    .getByRole("group", { name: "Sticker designer tabs" })
    .getByRole("button", { name: "Other Stickers" })
    .click();
  const form = controls.getByTestId("manual-label-form");
  await form.getByLabel("Label text").fill("Rack A, shelf 3");
  await form.getByLabel("Code", { exact: true }).fill("RACK-A-03");
  await form.getByLabel("Corner word (optional)").fill("Rack");
  await form.getByRole("button", { name: "Save label" }).click();
  await expect(form.getByTestId("saved-manual-labels").getByRole("status")).toContainText("Label RACK-A-03 saved.");
  const saved = form.getByRole("group", { name: "Saved labels" });
  await expect(saved).toContainText("Rack A, shelf 3");

  // Saving the same code again updates the saved label instead of adding a second one.
  await expect(form.getByRole("button", { name: "Update saved label" })).toBeVisible();

  await page.reload();
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await nav(page, /Designer/).click();
  await page
    .getByRole("group", { name: "Sticker designer tabs" })
    .getByRole("button", { name: "Other Stickers" })
    .click();
  await expect(form.getByLabel("Label text")).toHaveValue("");
  await saved.getByRole("button", { name: /Rack A, shelf 3/ }).click();
  await expect(form.getByLabel("Label text")).toHaveValue("Rack A, shelf 3");
  await expect(form.getByLabel("Code", { exact: true })).toHaveValue("RACK-A-03");
  await expect(form.getByLabel("Corner word (optional)")).toHaveValue("Rack");
  await expect(page.getByTestId("designer-preview-canvas")).toContainText("Rack A, shelf 3");

  await saved.getByRole("button", { name: "Remove saved label RACK-A-03" }).click();
  await expect(form.getByTestId("saved-manual-labels").getByRole("status")).toContainText(
    "Saved label RACK-A-03 removed."
  );
  await expect(form.getByRole("group", { name: "Saved labels" })).toHaveCount(0);

  await nav(page, /Library/).click();
  await expect(page.getByText("RACK-A-03")).toHaveCount(0);
  expect(errors).toEqual([]);
});
