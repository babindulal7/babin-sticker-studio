// ST-C02 and ST-C03 in the browser: the import preview lists its rows by what the import adds and by search, a row can be
// drawn as the label it would print (with Previous and Next through the rows the preview lists), and a duplicate SKU imports
// once.
import { test, expect } from "@playwright/test";
import { expectPrintedStarts } from "./printedText.js";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// Import is an action on the Library page now, not a navigation destination.
const openImport = async (page) => {
  await nav(page, /^Library$/).click();
  await page.getByRole("button", { name: "Import", exact: true }).click();
};

// The filters and the search only change which rows are listed. Each checkbox changes its own row in the whole preview.
test("the preview filters its rows by what the import adds and by search, and each checkbox changes its own row", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await openImport(page);
  await page
    .getByLabel("Or paste rows from a spreadsheet")
    .fill(
      "Item Name\tSKU\tCategory\tCopies\nFilter Alpha\tFT-001\tLens\t\nFilter Beta\tFT-002\tCable\t0\nFilter Gamma\tFT-003\tLens\t\n"
    );
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();

  await expect(page.getByText("Showing 3 of 3 rows")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Select all shown rows" })).toBeChecked();

  await page.getByLabel("Show rows").selectOption("invalid");
  await expect(page.getByText("Showing 1 of 3 rows")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr").first()).toContainText("FT-002");
  await expect(page.getByRole("checkbox", { name: "Select all shown rows" })).toBeDisabled();

  // The search narrows the list. Unticking the one row shown changes that row only.
  await page.getByLabel("Show rows").selectOption("all");
  await page.getByLabel("Search SKU or item name").fill("gamma");
  await expect(page.getByText("Showing 1 of 3 rows")).toBeVisible();
  await expect(page.locator("tbody tr").first()).toContainText("FT-003");
  await page.locator("tbody tr").first().getByRole("checkbox").uncheck();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ })).toBeEnabled();

  // A search that matches nothing lists no rows, and says so.
  await page.getByLabel("Search SKU or item name").fill("zzz-no-match");
  await expect(page.getByText("Showing 0 of 3 rows")).toBeVisible();
  await expect(page.getByText("No rows match this filter.")).toBeVisible();
  await page.getByLabel("Search SKU or item name").fill("");
  await expect(page.getByText("Showing 3 of 3 rows")).toBeVisible();

  // The select-all checkbox acts on the valid rows shown: ticking selects them, unticking clears them.
  await page.getByRole("checkbox", { name: "Select all shown rows" }).check();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(2 items\)/ })).toBeEnabled();
  await page.getByRole("checkbox", { name: "Select all shown rows" }).uncheck();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(0 items\)/ })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Select all shown rows" }).check();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(2 items\)/ })).toBeEnabled();

  // The filter lists the rows the import adds; the import keeps every selected row.
  await page.getByLabel("Show rows").selectOption("import");
  await expect(page.getByText("Showing 2 of 3 rows")).toBeVisible();
  await page.getByLabel("Show rows").selectOption("all");
  await page.getByRole("checkbox", { name: /Also add the copies to the print queue/ }).uncheck();
  await page.getByRole("button", { name: /Confirm Safe Merge \(2 items\)/ }).click();
  await expect(page.getByText("Successfully processed 2 equipment item(s).")).toBeVisible();
});

// A row is drawn as the label it would print. The text cut short is named under the label with the text it prints and the
// full value. Previous and Next step to the nearest rows the preview lists, even when the open label's own row is hidden.
test("a row is drawn as the label it would print, and Previous and Next step through the rows the preview lists", async ({
  page,
}) => {
  const long = "Extremely long equipment name for the label preview that runs well past the end of any sticker";
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await openImport(page);
  await page
    .getByLabel("Or paste rows from a spreadsheet")
    .fill(`Item Name\tSKU\tCategory\nLabel Lens\tLB-001\tLens\n${long}\tLB-002\tLens\nLabel Tripod\tLB-003\tGrip\n`);
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();

  await page.getByRole("button", { name: "Show label for LB-002" }).click();
  const panel = page.getByTestId("import-label-preview");
  await expect(panel).toContainText("Label for LB-002");
  await expect(panel).toContainText("2 of 3");
  await expect(panel.locator('[data-shortened="true"]').first()).toBeVisible();
  // The label measures again once its font loads, so wait for the report to settle on the cut text first.
  await expect(page.getByTestId("import-label-report")).toContainText("Cut short on this label");
  await expectPrintedStarts(page, "import-label-report");

  await panel.getByRole("button", { name: "Next row" }).click();
  await expect(panel).toContainText("Label for LB-003");
  await expect(panel).toContainText("3 of 3");
  await panel.getByRole("button", { name: "Previous row" }).click();
  await panel.getByRole("button", { name: "Previous row" }).click();
  await expect(panel).toContainText("Label for LB-001");
  await expect(panel.getByRole("button", { name: "Previous row" })).toBeDisabled();

  await panel.getByLabel("Label size").selectOption("t1");
  await expect(panel.getByLabel("Label size")).toHaveValue("t1");

  // Back to the last row, then hide the open row with a search: Previous goes to the nearest row listed before it.
  await panel.getByRole("button", { name: "Next row" }).click();
  await panel.getByRole("button", { name: "Next row" }).click();
  await expect(panel).toContainText("Label for LB-003");
  await page.getByLabel("Search SKU or item name").fill("lens");
  await expect(panel).toContainText("Not in the rows listed");
  await expect(panel.getByRole("button", { name: "Next row" })).toBeDisabled();
  await panel.getByRole("button", { name: "Previous row" }).click();
  await expect(panel).toContainText("Label for LB-001");
  await page.getByLabel("Search SKU or item name").fill("");
  await expect(panel).toContainText("1 of 3");

  await page.getByRole("button", { name: "Close label" }).click();
  await expect(page.getByTestId("import-label-preview")).toHaveCount(0);
});

// Two rows with one SKU import once, and a later row ticked after the first does not add a second item. A new file starts
// unacknowledged, so its duplicates are acknowledged again.
test("a duplicate SKU imports once, and a new analysis asks for the duplicate acknowledgement again", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await openImport(page);
  await page
    .getByLabel("Or paste rows from a spreadsheet")
    .fill("Item Name\tSKU\tCategory\nFirst Dup\tDUP-7\tLens\nSecond Dup\tDUP-7\tLens\n");
  await page.getByRole("button", { name: "Use pasted rows", exact: true }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();

  const acknowledge = page.getByRole("checkbox", { name: /I acknowledge duplicate SKUs/ });
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ })).toBeDisabled();
  await acknowledge.check();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ })).toBeEnabled();

  // Ticking the second row does not add a second item: the first ticked row is the one that imports.
  await page.locator("tbody tr", { hasText: "Second Dup" }).getByRole("checkbox").check();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ })).toBeEnabled();
  await page.getByLabel("Show rows").selectOption("skip");
  await expect(page.getByText("Showing 1 of 2 rows")).toBeVisible();
  await expect(page.locator("tbody tr").first()).toContainText("Second Dup");
  await page.getByLabel("Show rows").selectOption("all");

  // Going back and analysing again starts unacknowledged.
  await page.getByRole("button", { name: /Back to Mapping/ }).click();
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await expect(acknowledge).not.toBeChecked();
  await expect(page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ })).toBeDisabled();
  await acknowledge.check();
  await page.getByRole("button", { name: /Confirm Safe Merge \(1 items\)/ }).click();
  await expect(page.getByText("Successfully processed 1 equipment item(s).")).toBeVisible();
});
