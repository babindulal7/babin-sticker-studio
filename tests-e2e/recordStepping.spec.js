import { test, expect } from "@playwright/test";

const nav = (page, name) => page.locator("nav").getByRole("button", { name });

// The designer lists equipment in the order the Library shows it. Previous and Next step through that
// list one record at a time, stop at either end without wrapping, and keep the equipment name in step.
test("designer steps through the equipment list with Previous and Next", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await expect(
    page
      .getByText("CAM-FX3-01")
      .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
      .first()
  ).toBeVisible();
  await nav(page, /Designer/).click();

  const controls = page.getByTestId("designer-controls");
  const name = controls.getByTestId("designer-equipment-name");
  const position = controls.getByTestId("record-position");
  const previous = controls.getByRole("button", { name: "Previous equipment record" });
  const next = controls.getByRole("button", { name: "Next equipment record" });

  await expect(position).toHaveText(/^1 of \d+$/);
  const total = Number((await position.textContent()).split(" of ")[1]);
  expect(total).toBeGreaterThan(1);
  await expect(previous).toBeDisabled();
  const firstName = (await name.textContent()).trim();

  await next.click();
  await expect(position).toHaveText(`2 of ${total}`);
  await expect(name).not.toHaveText(firstName);
  const secondName = (await name.textContent()).trim();

  await previous.click();
  await expect(position).toHaveText(`1 of ${total}`);
  await expect(name).toHaveText(firstName);
  await expect(previous).toBeDisabled();

  await next.click();
  await expect(name).toHaveText(secondName);
  expect(errors).toEqual([]);
});
