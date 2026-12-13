import { test, expect } from "@playwright/test";
import { customTemplateId } from "../src/utils/customTemplate.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { buildPrintDocumentHtml } from "../src/utils/printUtils.js";
import {
  ARTWORK_PX_PER_MM,
  planSheets,
  compareArtworkPages,
  buildJobBundle,
  verifyBundle,
  pdfPageBoxes,
  checkArtworkPages,
} from "../src/utils/jobBundle.js";

const shape = "rounded",
  size = { shape, w: 55.5, h: 26, radius: 1.5 };
const id = customTemplateId(size);
const line = (sku, templateId) => ({
  item: { id: sku, sku, name: "Synthetic geometry sample", category: "Camera" },
  templateId,
  qty: 1,
  options: { theme: "light", codeType: "qr" },
});
for (const paper of ["A4", "Roll"]) {
  test("actual Chromium PDF and " + paper + " custom geometry agree with shared plan", async ({ page, context }) => {
    await page.goto("/");
    await expect(
      page
        .getByText("CAM-FX3-01")
        .or(page.getByRole("textbox", { name: "SKU of Sony FX3 Cinema Line Camera Kit" }))
        .first()
    ).toBeVisible();
    await page.locator("nav").getByRole("button", { name: "Production" }).click();
    await page.getByRole("button", { name: "Dimensions", exact: true }).click();
    await page.getByLabel("Width (mm)", { exact: true }).fill("55.5");
    await page.getByLabel("Height (mm)", { exact: true }).fill("26");
    await page.getByLabel("Shape", { exact: true }).selectOption("rounded");
    await page.getByLabel("Radius (mm)", { exact: true }).fill("1.5");
    if (paper === "Roll") await page.getByLabel("Paper", { exact: true }).selectOption("Roll");
    else await page.getByLabel("Reserve vinyl cutter marks").check();
    await expect(page.getByTestId("custom-geometry-status")).toContainText("Geometry checks passed");
    const cutter = paper === "A4" ? cutterSpacing({}) : null,
      bleed = cutter?.bleed || 0;
    const queue = [line("DEMO-CUSTOM", id), ...(paper === "A4" ? [line("DEMO-STANDARD", "t2x")] : [])];
    const plan = planJob(queue, { paperSize: paper, customGeometryProof: true, cutter });
    expect(plan.ok).toBe(true);
    const sheets = planSheets(plan),
      root = page.getByTestId("custom-proof-artwork");
    await expect(root.locator('[data-template-id="' + id + '"]')).toHaveCount(1);
    const contentHtml = await root.innerHTML();
    const printPage = await context.newPage();
    try {
      await printPage.setContent(
        buildPrintDocumentHtml({
          contentHtml,
          paperSize: paper,
          paperDims: { w: plan.pageW, h: plan.pageH },
          sheetMargin: 0,
          rollTemplateIds: plan.labels.map((l) => l.templateId),
          suppressWindowPrint: true,
          autoClose: false,
          title: "Synthetic custom geometry proof",
        })
      );
      await printPage.emulateMedia({ media: "print" });
      await printPage.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, (img) => img.decode()));
      });
      const read = await printPage.evaluate(
        ({ k, bleed }) => {
          const sheets = Array.from(document.querySelectorAll(".page-sheet,.roll-label"));
          const artwork = sheets.map((s) =>
            s.hasAttribute("data-sku")
              ? [
                  {
                    sku: s.dataset.sku,
                    templateId: s.dataset.templateId,
                    x: null,
                    y: null,
                    w: null,
                    h: null,
                  },
                ]
              : Array.from(s.querySelectorAll("[data-sku]"), (e) => ({
                  sku: e.dataset.sku,
                  templateId: e.dataset.templateId,
                  x: parseFloat(e.style.left) / k + bleed,
                  y: parseFloat(e.style.top) / k + bleed,
                  w: parseFloat(e.style.width) / k - 2 * bleed,
                  h: parseFloat(e.style.height) / k - 2 * bleed,
                }))
          );
          const custom = document.querySelector('[data-template-id^="custom-"]');
          const frame = custom.classList.contains("roll-label")
            ? custom.firstElementChild
            : custom.firstElementChild.firstElementChild;
          const css = getComputedStyle(frame);
          return {
            artwork,
            w: parseFloat(css.width) / k,
            h: parseFloat(css.height) / k,
            r: parseFloat(css.borderTopLeftRadius) / k,
            qr: !!frame.querySelector('svg[aria-label="Scan QR"]'),
          };
        },
        { k: ARTWORK_PX_PER_MM, bleed }
      );
      expect(read.w).toBeCloseTo(size.w, 1);
      expect(read.h).toBeCloseTo(size.h, 1);
      expect(read.r).toBeCloseTo(size.radius, 1);
      expect(read.qr).toBe(true);
      const labels = compareArtworkPages(read.artwork, sheets);
      expect(labels.errors).toEqual([]);
      const pdf = await printPage.pdf({ preferCSSPageSize: true, printBackground: true });
      const pages = checkArtworkPages(pdfPageBoxes(pdf), sheets);
      expect(pages.errors).toEqual([]);
      const built = buildJobBundle({
        plan,
        pdfBytes: pdf,
        artworkPages: read.artwork,
        cutterOn: paper === "A4",
      });
      expect(built.errors).toEqual([]);
      expect(built.ok).toBe(true);
      const verified = verifyBundle(built.zip);
      expect(verified.errors).toEqual([]);
      expect(verified.ok).toBe(true);
      expect(built.manifest.pages[0].placements.some((p) => p.templateId === id)).toBe(true);
      if (paper === "A4") {
        expect(built.manifest.files.some((f) => f.role === "cut-svg")).toBe(true);
        expect(built.manifest.files.some((f) => f.role === "cut-plt")).toBe(true);
      } else expect(built.manifest.files.some((f) => f.role === "cut-svg" || f.role === "cut-plt")).toBe(false);
      console.log(
        "Synthetic " +
          paper +
          " proof verified: Chromium PDF pages, actual DOM label size, " +
          (paper === "A4" ? "SVG/PLT round-trip" : "exact roll page size")
      );
    } finally {
      await printPage.close();
    }
    await page
      .locator("nav")
      .getByRole("button", { name: /Print Queue/ })
      .click();
    await expect(page.getByText("Your print queue is empty.")).toBeVisible();
  });
}
