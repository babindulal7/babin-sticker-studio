// ST-C02 in the browser: the designer's preview samples mark text cut short on the label and name it under the preview,
// and stepping through 100 varied records draws each one, with nothing left over from the record before.
import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

async function openDesignerFor(page, sku) {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("tr", { hasText: sku })
    .getByRole("button", { name: /Design/ })
    .click();
  await expect(page.getByTestId("shortened-report")).toBeVisible();
}

test("the widest characters are cut short on a micro tag, the report names them, and the samples draw", async ({
  page,
}) => {
  await openDesignerFor(page, "CAM-FX3-01");
  await page.getByLabel("More sticker sizes").selectOption("t1");

  await page.getByLabel("Preview sample text").selectOption("widest");
  await expect(page.getByTestId("shortened-report")).toContainText("Cut short on this label");
  await expect(page.locator('[data-shortened="true"]').first()).toBeVisible();

  await page.getByLabel("Preview sample text").selectOption("missing");
  await expect(page.getByTestId("designer-preview-canvas")).toContainText("Equipment Item");

  await page.getByLabel("Preview sample text").selectOption("record");
  await expect(page.getByTestId("designer-preview-canvas")).toContainText("CAM-FX3-01");
});

test("stepping through 100 varied records draws each one, with no text left from the record before", async ({
  page,
}) => {
  const rows = Array.from({ length: 100 }, (_, i) => {
    const n = String(i + 1).padStart(3, "0");
    return `Rec ${n} ${"Lens kit ".repeat(i % 6)}`.trim() + `,E2E-REC-${n},Lens`;
  });
  const csv = ["Item Name,SKU,Category", ...rows].join("\n") + "\n";

  await page.goto("/");
  await nav(page, /Import/).click();
  await page.getByTestId("inventory-file-input").setInputFiles({
    name: "records.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  });
  await page.getByRole("button", { name: /Analyze & Preview/ }).click();
  await page.getByRole("button", { name: /Confirm Safe Merge \(100 items\)/ }).click();

  await page
    .locator("tr", { hasText: "E2E-REC-001" })
    .getByRole("button", { name: /Design/ })
    .click();
  await page.getByText("Change equipment", { exact: true }).click();
  await page.getByLabel("Search equipment", { exact: true }).fill("E2E-REC-");

  const canvas = page.getByTestId("designer-preview-canvas");
  const position = page.getByTestId("record-position");
  const next = page.getByRole("button", { name: "Next equipment record" });
  const previous = page.getByRole("button", { name: "Previous equipment record" });

  // Start at the first record of the filtered list, whatever order the list is in.
  while (await previous.isEnabled()) await previous.click();
  await expect(position).toHaveText("1 of 100");

  const drawn = [];
  for (let step = 0; step < 100; step += 1) {
    const skus = [...new Set((await canvas.innerText()).match(/E2E-REC-\d{3}/g) || [])];
    // One record is drawn: its own SKU, and no SKU of a record stepped past.
    expect(skus, `record ${step + 1}`).toHaveLength(1);
    drawn.push(skus[0]);
    if (step === 99) break;
    const before = await position.innerText();
    await next.click();
    await expect(position).not.toHaveText(before);
  }

  await expect(position).toHaveText("100 of 100");
  expect(new Set(drawn).size).toBe(100);
});
