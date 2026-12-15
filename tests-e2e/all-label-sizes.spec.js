// Owner-reported label acceptance: measure actual artwork, not the surrounding Designer UI.
import { test, expect } from "@playwright/test";

const PRESETS = [
  ["t1", 32, 10],
  ["t1l", 45, 15],
  ["t2", 38, 19],
  ["t2x", 51, 25],
  ["t2l", 45, 25],
  ["t2m", 62, 29],
  ["t3", 70, 30],
  ["t4", 100, 45],
  ["tc", 98, 15],
  ["tp", 32, 10],
  ["tq", 51, 25],
  ["tsq", 40, 40],
  ["tcr", 30, 30],
  ["tov", 51, 25],
];

const SKU = "LEN-CH75250-01";
const NAME = "CHIOPT XTREME 75–250mm T3.2 Cine Zoom";
const SHORT = "CHIOPT 75–250 T3.2";
const TEXT_ONLY = new Set(["tp", "tq"]);
const MAIN_SIZES = new Set(["tc", "t1l", "t2x", "t3", "t4", "tcr", "tsq", "tov"]);

async function inspectArtwork(art, { widthMm, sku, name, short }) {
  return art.evaluate(
    (root, args) => {
      const compact = (s) => s.replace(/\s+/g, "");
      const frame = root.getBoundingClientRect();
      const pxPerMm = frame.width / args.widthMm;
      const clips = (element, rect) => {
        for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
          const style = getComputedStyle(ancestor);
          const box = ancestor.getBoundingClientRect();
          const clipX = ancestor === root || /hidden|clip|auto|scroll/.test(style.overflowX);
          const clipY = ancestor === root || /hidden|clip|auto|scroll/.test(style.overflowY);
          if (
            (clipX && (rect.left < box.left - 1 || rect.right > box.right + 1)) ||
            (clipY && (rect.top < box.top - 1 || rect.bottom > box.bottom + 1))
          )
            return true;
          if (ancestor === root) break;
        }
        return false;
      };
      const leaves = [...root.querySelectorAll("div, span")].filter(
        (el) => el.children.length === 0 && el.textContent.trim()
      );
      const leafRects = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      };
      const find = (values) =>
        leaves.filter((el) => values.some((v) => compact(el.textContent) === compact(v)));
      const skus = find([args.sku]);
      const names = find([args.name, args.short]);
      const fullyVisible = (els) =>
        els.length > 0 &&
        els.every((el) => {
          const rects = leafRects(el);
          return rects.length > 0 && rects.every((rect) => !clips(el, rect));
        });
      const codes = [...root.querySelectorAll('svg[aria-label="Scan QR"]')].map((svg) => {
        const wrapper = svg.parentElement;
        const box = wrapper.getBoundingClientRect();
        const symbol = svg.getBoundingClientRect();
        const modules = svg.viewBox.baseVal.width;
        const overlaps = [...skus, ...names].some((el) =>
          leafRects(el).some(
            (r) => r.left < box.right - 1 && r.right > box.left + 1 && r.top < box.bottom - 1 && r.bottom > box.top + 1
          )
        );
        return {
          widthMm: box.width / pxPerMm,
          widthFraction: box.width / frame.width,
          moduleMm: modules ? symbol.width / pxPerMm / modules : 0,
          clipped: clips(wrapper, box),
          overlaps,
        };
      });
      return {
        skuVisible: fullyVisible(skus),
        nameVisible: fullyVisible(names),
        shortened: [...root.querySelectorAll('[data-shortened="true"]')].map((el) => el.textContent),
        codes,
      };
    },
    { widthMm, sku, name, short }
  );
}

for (const smallCodes of [false, true]) {
  test(`all 14 preset label sizes preserve identity and QR geometry (small QR: ${smallCodes})`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(180000);
    await page.addInitScript((enabled) => {
      localStorage.setItem("babin_sticker_settings", JSON.stringify({ codeOnSmallLabels: enabled }));
    }, smallCodes);
    await page.goto("/");
    await page.locator("nav").getByRole("button", { name: /Import/ }).click();
    await page
      .getByLabel(/Or paste rows from a spreadsheet/)
      .fill(`Item Name\tShort Name\tSKU\tCategory\n${NAME}\t${SHORT}\t${SKU}\tLens`);
    await page.getByRole("button", { name: /Use pasted rows/ }).click();
    await page.getByRole("button", { name: /Analyze & Preview/ }).click();
    await page.getByRole("button", { name: /Confirm Safe Merge/ }).click();
    await page.locator("tr", { hasText: SKU }).getByRole("button", { name: /Design/ }).click();
    await page.getByLabel("QR mode").selectOption("sku-only");

    const report = [];
    for (const [id, w, h] of PRESETS) {
      if (MAIN_SIZES.has(id)) {
        await page.locator(`button[data-size-id="${id}"]`).first().click();
      } else {
        await page.getByLabel("More sticker sizes").selectOption(id);
      }
      await expect(page.locator(`button[data-size-id="${id}"]`).first()).toHaveAttribute("aria-pressed", "true");
      const art = page.locator(".dsg-sticker > div").first();
      await expect(art).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => new Promise(requestAnimationFrame)));
      const facts = await inspectArtwork(art, { widthMm: w, sku: SKU, name: NAME, short: SHORT });
      report.push({ id, w, h, ...facts });
      await testInfo.attach(`label-${id}`, { body: await art.screenshot(), contentType: "image/png" });
      expect.soft(facts.skuVisible, `${id}: full SKU visible`).toBe(true);
      if (!TEXT_ONLY.has(id)) {
        expect.soft(facts.nameVisible, `${id}: complete full or short equipment name visible`).toBe(true);
      }
      const expectsQr = !TEXT_ONLY.has(id) && (h > 19 || smallCodes);
      expect.soft(facts.codes.length, `${id}: expected QR presence`).toBe(expectsQr ? 1 : 0);
      for (const code of facts.codes) {
        expect.soft(code.clipped, `${id}: QR inside label`).toBe(false);
        expect.soft(code.overlaps, `${id}: QR does not overlap identity text`).toBe(false);
        expect.soft(code.moduleMm, `${id}: QR module sheet-print threshold`).toBeGreaterThanOrEqual(0.25);
      }
    }
    await testInfo.attach("all-size-geometry-audit", {
      body: JSON.stringify(report, null, 2),
      contentType: "application/json",
    });
  });
}
