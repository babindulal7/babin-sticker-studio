import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// ST-C03, roadmap fixture FX-1: several manual labels pasted from a spreadsheet. Leading zeros and each row's copies
// are kept, a bad row is shown and blocks the batch, and the Library is left as it was.
test("designer queues pasted manual label rows without touching the Library", async ({ page }) => {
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
  const panel = controls.getByTestId("manual-batch-paste");
  await panel.getByText("Paste several labels").click();

  const pasted = panel.getByLabel("Pasted rows");
  // A Library SKU on one row blocks the whole batch, and the row says why.
  await pasted.fill(["Label text\tCode\tCopies", "Rack A\t0007\t2", "Camera\tCAM-FX3-01\t1"].join("\n"));
  await panel.getByRole("button", { name: "Check pasted rows" }).click();
  const table = panel.getByTestId("manual-batch-table");
  await expect(table.locator('tr[data-row-ok="no"]')).toContainText("already the SKU of");
  await expect(panel.getByRole("button", { name: /labels to Print Queue/ })).toBeDisabled();

  await pasted.fill(
    [
      "Label text\tCode\tCorner word\tCopies",
      "Rack A\t0007\tRack\t2",
      "Rack B\t0008\tRack\t1",
      "Lens case\tBR-0010\tCase\t3",
    ].join("\n")
  );
  await panel.getByRole("button", { name: "Check pasted rows" }).click();
  await expect(table.locator('tr[data-row-ok="yes"]')).toHaveCount(3);
  await expect(table).toContainText("0007");
  const add = panel.getByRole("button", { name: "Add 6 labels to Print Queue" });
  await expect(add).toBeEnabled();
  await add.click();

  await nav(page, /Print Queue/).click();
  await expect(page.getByRole("button", { name: /Print 6 Stickers/ })).toBeVisible();
  await expect(page.getByText("0007").first()).toBeVisible();
  await expect(page.getByText("BR-0010").first()).toBeVisible();

  await nav(page, /Library/).click();
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(libraryRows);
  await expect(page.getByText("BR-0010")).toHaveCount(0);
  expect(errors).toEqual([]);
});
