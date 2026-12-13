import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// A Copies column sets how many labels each imported row prints. The copies join the print queue in the same step as the
// import, at each item's saved size. A bad copies value stops only its own row, and the preview says why.
test("a Copies column adds each imported row's copies to the print queue", async ({ page }) => {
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
    .fill(
      "Item Name\tSKU\tCategory\tCopies\nCopy Tag\tCP-001\tLens\t3\nCopy Cable\tCP-002\tCable\t\nBad Copies\tCP-003\tLens\t0\n"
    );
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await expect(page.getByText("e.g. 3 · 0")).toBeVisible();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();

  await expect(page.getByText('Row 3: Copies must be a whole number from 1 to 500, not "0".')).toBeVisible();
  await expect(page.getByTestId("copies-queue-option")).toContainText(
    "Also add the copies to the print queue: 4 label(s) for 2 item(s)"
  );
  await page.getByRole("button", { name: /Confirm Safe Merge \(2 items\)/ }).click();
  await expect(
    page.getByText("Successfully processed 2 equipment item(s). Added 4 label(s) to the print queue.")
  ).toBeVisible();

  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("print-queue-row")).toHaveCount(2);
  await expect(page.getByLabel(/Quantity for CP-001/)).toHaveValue("3");
  await expect(page.getByLabel(/Quantity for CP-002/)).toHaveValue("1");
});

test("untick the copies option and the import adds nothing to the print queue", async ({ page }) => {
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
    .fill("Item Name\tSKU\tCategory\tCopies\nNo Queue Tag\tCP-010\tLens\t5\n");
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("checkbox", { name: /Also add the copies to the print queue/ }).uncheck();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();
  await expect(page.getByText("Successfully processed 1 equipment item(s).")).toBeVisible();

  await nav(page, /Print Queue/).click();
  await expect(page.getByText("Your print queue is empty.")).toBeVisible();
});

// A line the Library makes for an item carries the saved settings. A later import of that item at the same copies must
// not be refused for those settings: it adds nothing, and the result says the queue already has the copies.
test("an item the Library already queued at the same copies is not refused by a later import", async ({ page }) => {
  const sheet = "Item Name\tSKU\tCategory\tCopies\nLibrary Tag\tCP-020\tLens\t\n";
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await nav(page, /Import/).click();
  await page.getByLabel("Or paste rows from a spreadsheet").fill(sheet);
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("checkbox", { name: /Also add the copies to the print queue/ }).uncheck();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();
  await expect(page.getByText("Successfully processed 1 equipment item(s).")).toBeVisible();

  await nav(page, /Library/).click();
  await page.locator("tr", { hasText: "CP-020" }).getByTestId("queue-item").click();

  await nav(page, /Import/).click();
  await page.getByLabel("Or paste rows from a spreadsheet").fill(sheet);
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();
  await expect(
    page.getByText("Successfully processed 1 equipment item(s). The print queue already has these copies.")
  ).toBeVisible();

  await nav(page, /Print Queue/).click();
  await expect(page.getByTestId("print-queue-row")).toHaveCount(1);
  await expect(page.getByLabel(/Quantity for CP-020/)).toHaveValue("1");
});
