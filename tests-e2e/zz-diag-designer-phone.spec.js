// TEMPORARY diagnostic for ui-designer.spec.js:96 (phone preview). Never fails; logs geometry. Remove once fixed.
import { test, expect } from "@playwright/test";

test("diag designer phone geometry", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
  await page
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await expect(page.getByTestId("designer-controls")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.waitForTimeout(1500);
  const out = await page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        cls: String(el.className).slice(0, 80),
        r: [r.x, r.y, r.width, r.height].map(Math.round),
        disp: cs.display,
        h: cs.height,
        rows: cs.gridTemplateRows,
        ov: cs.overflow,
      };
    };
    const ws = document.querySelector('[data-testid="designer-workspace"]');
    const chain = [];
    for (let n = ws; n && n !== document.body; n = n.parentElement) chain.push(box(n));
    return {
      chain,
      modeBar: box(document.querySelector(".fd-mode-bar")),
      preview: box(document.querySelector('[data-testid="designer-preview"]')),
      previewKids: [...(document.querySelector('[data-testid="designer-preview"]')?.children || [])].map(box),
      controls: box(document.querySelector('[data-testid="designer-controls"]')),
      sticker: box(ws && ws.querySelector(".dsg-sticker")),
      stickerParents: (() => {
        const s = ws && ws.querySelector(".dsg-sticker");
        const a = [];
        for (let n = s && s.parentElement, i = 0; n && i < 6; n = n.parentElement, i += 1) a.push(box(n));
        return a;
      })(),
    };
  });
  console.log(`DIAGD ${JSON.stringify(out)}`);
});
