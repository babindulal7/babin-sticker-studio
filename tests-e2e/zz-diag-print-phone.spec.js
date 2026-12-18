// TEMPORARY diagnostic for the phone Print Queue size check (ui-print.spec.js:120). It never fails; it logs what it
// measures so the cause can be read from the CI log. Remove once the cause is fixed.
import { test, expect } from "@playwright/test";

const ITEM = { id: "demo-1", sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" };

for (let run = 1; run <= 6; run += 1) {
  test(`diag phone print sizes run ${run}`, async ({ page }) => {
    await page.addInitScript(
      (seed) => {
        localStorage.setItem("babin_sticker_queue", JSON.stringify(seed));
      },
      [{ item: ITEM, templateId: "t3", qty: 2 }]
    );
    await page.goto("/");
    await expect(page.getByText("CAM-FX3-01").first()).toBeVisible();
    await page
      .locator("nav")
      .getByRole("button", { name: /Print Queue/ })
      .click();
    await expect(page.getByTestId("print-workspace")).toBeAttached();
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.locator(".app")).toHaveAttribute("data-nav", "bar");
    for (const wait of [0, 300, 1500]) {
      if (wait) await page.waitForTimeout(wait);
      const out = await page.evaluate(() => {
        const ws = document.querySelector('[data-testid="print-workspace"]');
        const rows = [];
        for (const el of ws.querySelectorAll("button")) {
          if (!el.getClientRects().length) continue;
          const r = el.getBoundingClientRect();
          if (Math.min(r.width, r.height) >= 44) continue;
          const cs = getComputedStyle(el);
          const chain = [];
          for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
            const c = getComputedStyle(n);
            if (c.transform !== "none" || c.zoom !== "1" || c.scale !== "none")
              chain.push(`${n.tagName}.${n.className}|t=${c.transform}|z=${c.zoom}|s=${c.scale}`);
          }
          rows.push({
            label: el.getAttribute("aria-label") || el.textContent.trim(),
            cls: el.className,
            rect: [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 100) / 100),
            offset: [el.offsetWidth, el.offsetHeight],
            css: {
              w: cs.width,
              h: cs.height,
              minW: cs.minWidth,
              minH: cs.minHeight,
              disp: cs.display,
              box: cs.boxSizing,
              hit: cs.getPropertyValue("--hit"),
              anim: cs.animationName,
              tr: cs.transition,
            },
            parent: `${el.parentElement.className} w=${el.parentElement.getBoundingClientRect().width}`,
            chain,
          });
        }
        return {
          inner: window.innerWidth,
          dpr: window.devicePixelRatio,
          vv: window.visualViewport ? [window.visualViewport.scale, window.visualViewport.width] : null,
          rows,
        };
      });
      console.log(`DIAG run=${test.info().title} wait=${wait} ${JSON.stringify(out)}`);
    }
  });
}
