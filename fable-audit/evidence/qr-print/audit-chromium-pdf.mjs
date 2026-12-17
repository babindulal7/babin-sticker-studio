import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const PR92_DIR = "C:/Users/use/Documents/GitHub/bss-v1-1-improvements";
const CHROMIUM_EXE = "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print";

const { chromium } = await import(pathToFileURL(path.join(PR92_DIR, "node_modules/playwright/index.mjs")).href);
const printUtils = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/printUtils.js")).href);
const jobBundle = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/jobBundle.js")).href);
const tokens = await import(pathToFileURL(path.join(MAIN_WT, "src/config/tokens.js")).href);
const cutterUtils = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/cutterUtils.js")).href);

const plansData = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "plans-for-pdf.json"), "utf8"));
const k = jobBundle.ARTWORK_PX_PER_MM;

function renderPlacedPlaceholderHtml(placed, { bleed = 0, theme = "light", showOutline = true } = {}) {
  const b = bleed;
  const t = placed.t;
  const bg = theme === "dark" ? "#000000" : theme === "warning" ? "#F5C542" : "#FFFFFF";
  const fg = theme === "dark" ? "#FFFFFF" : "#000000";
  return `<div data-sku="${placed.entry.sku}" data-template-id="${t.id}" data-theme="${theme}" style="position:absolute;left:${(placed.x - b) * k}px;top:${(placed.y - b) * k}px;width:${(placed.w + b * 2) * k}px;height:${(placed.h + b * 2) * k}px;background:${b ? bg : "transparent"};-webkit-print-color-adjust:exact;print-color-adjust:exact;">
    <div style="position:absolute;left:${b * k}px;top:${b * k}px;${placed.rotated ? `transform:translateX(${t.h * k}px) rotate(90deg);transform-origin:0 0;` : ""}">
      <div style="width:${t.w * k}px;height:${t.h * k}px;background:${bg};color:${fg};${showOutline ? "border:1px solid #BBBBBB;" : ""}box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-family:Arial,sans-serif;font-size:${Math.max(7, t.h * 0.6)}px;">${placed.entry.sku} (${t.w}x${t.h})</div>
    </div>
  </div>`;
}

function renderCutterMarksSvg(pageW, pageH, corner, sheetNo, sheetCount) {
  const marks = cutterUtils.markCentres(pageW, pageH);
  const arms = cutterUtils.originArms(pageW, pageH, corner, 5);
  const o = arms.origin;
  const rulerX = (pageW - 100) / 2;
  const rulerY = pageH - 9;
  const markEls = Object.values(marks)
    .map(
      (m) =>
        `<g stroke="#000000" fill="none"><circle cx="${m.x}" cy="${m.y}" r="${cutterUtils.MARK_RADIUS_MM}" stroke-width="0.25"/><path d="M${m.x - 4},${m.y}H${m.x + 4}M${m.x},${m.y - 4}V${m.y + 4}" stroke-width="0.15"/><circle cx="${m.x}" cy="${m.y}" r="0.35" fill="#000000" stroke="none"/></g>`
    )
    .join("");
  return `<svg viewBox="0 0 ${pageW} ${pageH}" style="position:absolute;left:0;top:0;width:${pageW}mm;height:${pageH}mm;pointer-events:none;overflow:visible;">${markEls}<path d="M${o.x},${o.y}L${arms.xEnd.x},${arms.xEnd.y}M${o.x},${o.y}L${arms.yEnd.x},${arms.yEnd.y}" stroke="#000000" stroke-width="0.6"/><g stroke="#000000" stroke-width="0.2"><line x1="${rulerX}" y1="${rulerY}" x2="${rulerX + 100}" y2="${rulerY}"/></g><text x="${pageW / 2}" y="${rulerY + 3}" font-size="1.9" text-anchor="middle" fill="#000000" font-family="Arial,sans-serif">Print at 100% · sheet ${sheetNo} of ${sheetCount}</text></svg>`;
}

function buildHtmlForPlan(plan, { cutterOn = false, cutter = null } = {}) {
  const isRoll = plan.paperSize === "Roll";
  const rollRows = isRoll && Boolean(plan.lanes);
  const paperDims = isRoll
    ? printUtils.getPaperDimensions("Roll", plan.labels[0]?.templateId)
    : { ...printUtils.getPaperDimensions(plan.paperSize), w: plan.pageW, h: plan.pageH };

  let contentHtml = "";
  if (rollRows) {
    contentHtml = plan.pages
      .map((page) => {
        const first = page.items[0];
        const inner = page.items.map((pl) => renderPlacedPlaceholderHtml(pl, { bleed: 0, theme: pl.entry.options?.theme || "light", showOutline: false })).join("");
        return `<div class="roll-label" data-lanes="${plan.lanes.count}" style="page:${printUtils.rollRowPageName(first.entry.templateId, plan.lanes.rowWidthMm)};position:relative;display:block;width:${plan.lanes.rowWidthMm * k}px;height:${first.h * k}px;">${inner}</div>`;
      })
      .join("\n");
  } else if (isRoll) {
    contentHtml = plan.pages
      .map((page) => {
        const it = page.items[0];
        const t = it.t;
        return `<div class="roll-label" data-sku="${it.entry.sku}" data-template-id="${t.id}" style="page:${printUtils.rollPageName(it.entry.templateId)};"><div style="width:${t.w * k}px;height:${t.h * k}px;background:#FFFFFF;color:#000000;border:1px solid #BBBBBB;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-family:Arial,sans-serif;font-size:${Math.max(6, t.h * 0.4)}px;">${it.entry.sku} (${t.w}x${t.h})</div></div>`;
      })
      .join("\n");
  } else {
    contentHtml = plan.pages
      .map((page, pIdx) => {
        const itemsHtml = page.items
          .map((pl) =>
            renderPlacedPlaceholderHtml(pl, {
              bleed: cutterOn ? cutter.bleed : 0,
              theme: pl.entry.options?.theme || "light",
              showOutline: !cutterOn,
            })
          )
          .join("");
        const marksHtml = cutterOn ? renderCutterMarksSvg(paperDims.w, paperDims.h, "bottom-right", pIdx + 1, plan.pages.length) : "";
        return `<div class="page-sheet" style="padding:0;">${itemsHtml}${marksHtml}</div>`;
      })
      .join("\n");
  }

  return printUtils.buildPrintDocumentHtml({
    contentHtml,
    paperSize: plan.paperSize,
    paperDims,
    sheetMargin: 5,
    title: `Audit PDF ${plan.jobId}`,
    autoClose: false,
    suppressWindowPrint: true,
    rollTemplateIds: plan.labels.map((e) => e.templateId),
    rollRowWidthMm: rollRows ? plan.lanes.rowWidthMm : null,
    calibration: null,
  });
}

const scenarios = [
  { key: "a4-portrait", plan: plansData.a4Portrait, cutterOn: false },
  { key: "a4-landscape", plan: plansData.a4Landscape, cutterOn: false },
  { key: "a3-portrait", plan: plansData.a3Portrait, cutterOn: false },
  { key: "letter-portrait", plan: plansData.letterPortrait, cutterOn: false },
  { key: "a4-portrait-cutter", plan: plansData.a4PortraitCutter, cutterOn: true },
  { key: "mixed-roll", plan: plansData.mixedRoll, cutterOn: false },
  { key: "roll-lanes-2", plan: plansData.rollLanes2, cutterOn: false },
];

const pdfResults = [];
let browser;
try {
  browser = await chromium.launch({
    executablePath: CHROMIUM_EXE,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  const context = await browser.newContext();
  for (const s of scenarios) {
    const html = buildHtmlForPlan(s.plan, { cutterOn: s.cutterOn, cutter: plansData.cutter });
    const htmlPath = path.join(OUT_DIR, `sample-${s.key}.html`);
    const pdfPath = path.join(OUT_DIR, `sample-${s.key}.pdf`);
    fs.writeFileSync(htmlPath, html, "utf8");

    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
    });
    const pdfBuf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    fs.writeFileSync(pdfPath, pdfBuf);

    // Read actual rendered DOM artwork coordinates via page.evaluate matching readArtworkPages
    const artworkPages = await page.evaluate(
      ({ isRoll, bleedMm, pxPerMm }) => {
        const sheets = Array.from(document.querySelectorAll(isRoll ? ".roll-label" : ".page-sheet"));
        const pxVal = (v) => {
          const n = parseFloat(String(v ?? "").replace(/px$/, ""));
          return Number.isFinite(n) ? n : NaN;
        };
        return sheets.map((sheet) => {
          const sku = sheet.getAttribute("data-sku");
          if (sku != null) return [{ sku, templateId: sheet.getAttribute("data-template-id"), x: null, y: null, w: null, h: null }];
          return Array.from(sheet.querySelectorAll("[data-sku]"), (el) => ({
            sku: el.getAttribute("data-sku"),
            templateId: el.getAttribute("data-template-id"),
            x: pxVal(el.style.left) / pxPerMm + bleedMm,
            y: pxVal(el.style.top) / pxPerMm + bleedMm,
            w: pxVal(el.style.width) / pxPerMm - 2 * bleedMm,
            h: pxVal(el.style.height) / pxPerMm - 2 * bleedMm,
          }));
        });
      },
      { isRoll: s.plan.paperSize === "Roll", bleedMm: s.cutterOn ? plansData.cutter.bleed : 0, pxPerMm: k }
    );
    await page.close();

    const pdfBytes = new Uint8Array(pdfBuf);
    const pdfBoxes = jobBundle.pdfPageBoxes(pdfBytes);
    const plannedSheets = jobBundle.planSheets(s.plan);
    const pageCheck = jobBundle.checkArtworkPages(pdfBoxes, plannedSheets);
    const labelCheck = jobBundle.compareArtworkPages(artworkPages, plannedSheets);

    // Build and verify full job bundle ZIP for a4-portrait-cutter and a4-landscape and mixed-roll
    let bundleCheck = null;
    if (["a4-portrait-cutter", "a4-landscape", "mixed-roll", "a3-portrait", "letter-portrait", "roll-lanes-2"].includes(s.key)) {
      const built = jobBundle.buildJobBundle({
        plan: s.plan,
        revision: 1,
        pdfBytes,
        artworkPages,
        cutterOn: s.cutterOn,
        corner: plansData.cutterProfile.corner,
        profile: s.cutterOn ? plansData.cutterProfile : null,
        createdAt: "2026-12-16T16:00:00.000Z",
      });
      if (built.ok) {
        fs.writeFileSync(path.join(OUT_DIR, `sample-${s.key}.zip`), built.zip);
        const verified = jobBundle.verifyBundle(built.zip);
        bundleCheck = { buildOk: true, verifyOk: verified.ok, errors: verified.errors, zipName: built.zipName, bytes: built.zip.length };
      } else {
        bundleCheck = { buildOk: false, verifyOk: false, errors: built.errors };
      }
    }

    const pageComparisons = plannedSheets.map((ps, i) => {
      const got = pdfBoxes[i] || { widthMm: null, heightMm: null };
      const dw = got.widthMm != null ? Number((got.widthMm - ps.widthMm).toFixed(3)) : null;
      const dh = got.heightMm != null ? Number((got.heightMm - ps.heightMm).toFixed(3)) : null;
      const pass = got.widthMm != null && Math.abs(dw) <= jobBundle.PDF_MM_TOLERANCE && Math.abs(dh) <= jobBundle.PDF_MM_TOLERANCE;
      return { page: i + 1, pageId: ps.pageId, plannedW: ps.widthMm, plannedH: ps.heightMm, pdfW: got.widthMm, pdfH: got.heightMm, deltaW: dw, deltaH: dh, pass };
    });

    pdfResults.push({
      scenario: s.key,
      paperSize: s.plan.paperSize,
      orientation: s.plan.orientation,
      cutterOn: s.cutterOn,
      plannedPageCount: plannedSheets.length,
      pdfPageCount: pdfBoxes.length,
      pdfBytes: pdfBytes.length,
      fontStreams: jobBundle.countFontStreams(pdfBytes),
      toleranceMm: jobBundle.PDF_MM_TOLERANCE,
      pageCheckOk: pageCheck.ok,
      pageCheckErrors: pageCheck.errors,
      labelCheckOk: labelCheck.ok,
      labelCheckErrors: labelCheck.errors,
      pageComparisons,
      bundleCheck,
    });
  }
} finally {
  if (browser) await browser.close();
}

fs.writeFileSync(path.join(OUT_DIR, "pdf-geometry-results.json"), JSON.stringify({ generatedAt: new Date().toISOString(), chromium: CHROMIUM_EXE, results: pdfResults }, null, 2));
console.log("=== PDF Geometry Results ===");
for (const r of pdfResults) {
  console.log(r.scenario, {
    pages: `${r.pdfPageCount}/${r.plannedPageCount}`,
    pageCheckOk: r.pageCheckOk,
    labelCheckOk: r.labelCheckOk,
    bundleCheck: r.bundleCheck,
    comparisons: r.pageComparisons,
    errors: r.pageCheckErrors,
  });
}
