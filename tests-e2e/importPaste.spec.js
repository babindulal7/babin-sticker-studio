import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// Pasted spreadsheet rows follow the same path as a file: the mapping table shows sample values from the rows,
// and the leading zeros of a code are kept all the way into the library.
test("paste spreadsheet rows, see sample values while mapping, and import them with their codes intact", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await nav(page, /Import/).click();

  await page
    .getByLabel("Or paste rows from a spreadsheet")
    .fill("Item Name\tSKU\tCategory\nPasted Tag\t0042\tLens\nPasted Cable\t0043\tCable\n");
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();

  await expect(page.getByText("e.g. 0042 · 0043")).toBeVisible();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge \(2 items\)/ }).click();
  await expect(page.getByText("Successfully processed 2 equipment item(s)")).toBeVisible();

  await nav(page, /Library/).click();
  await expect(page.getByText("0042").first()).toBeVisible();
  await expect(page.getByText("0043").first()).toBeVisible();
});
