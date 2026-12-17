// An item with a serial number is one physical unit: copies above 1 are refused. Numbering each copy is the way to print a
// series of units, which is not copies.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// Import is an action on the Library page now, not a navigation destination.
const openImport = async (page) => {
  await nav(page, /^Library$/).click();
  await page.getByRole("button", { name: "Import", exact: true }).click();
};

test("the import refuses copies above 1 of an item with a serial number, and says why", async ({ page }) => {
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await openImport(page);
  await page
    .getByLabel("Or paste rows from a spreadsheet")
    .fill("Item Name\tSKU\tCategory\tSerial Number\tCopies\nSerial Lens\tSN-LENS-2\tLens\tS-4471\t2\n");
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();

  await expect(
    page.getByText("Row 1: SN-LENS-2 has a serial number, so it prints one label. Set its copies to 1.")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(0 items\)/ })).toBeDisabled();
});

test("the designer prints one label of a serialized item until its copies are numbered, and the reason is shown", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await openImport(page);
  await page
    .getByLabel("Or paste rows from a spreadsheet")
    .fill("Item Name\tSKU\tCategory\tSerial Number\nSerial Lens\tSN-LENS-1\tLens\tS-4471\n");
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();

  await page
    .locator("tr", { hasText: "SN-LENS-1" })
    .getByRole("button", { name: /Design/ })
    .click();
  await expect(page.getByTestId("serial-copies-note")).toHaveCount(0);

  await page.getByLabel("Sticker quantity").fill("2");
  await expect(page.getByTestId("serial-copies-note")).toContainText(
    "SN-LENS-1 has a serial number, so it prints one label. Set its copies to 1."
  );
  await expect(page.getByRole("button", { name: /Add 2 to Print Queue/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Print Now \(2\)/ })).toBeDisabled();

  // Numbering each copy makes a series of units, which the note does not refuse.
  await page.getByRole("checkbox", { name: "Number each copy" }).check();
  await expect(page.getByTestId("serial-copies-note")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Add 2 to Print Queue/ })).toBeEnabled();
});
