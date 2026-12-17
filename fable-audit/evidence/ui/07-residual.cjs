// Residual checks: Verify after Job history, paper size sources, inline focus ring, 1024 actions column,
// long text, toast overlap, low-height viewport, print queue with rows.
const fs = require("fs");
const path = require("path");
const { launch, open, shot, makeItems, VIEWPORTS, OUT, MAIN, PR92 } = require("./lib.cjs");
const URL = process.argv[2] === "pr92" ? PR92 : MAIN;
const TAG = process.argv[2] === "pr92" ? "pr92" : "main";
const out = {};
const save = () => fs.writeFileSync(path.join(OUT, `07-residual-${TAG}.json`), JSON.stringify(out, null, 1));
const nav = (page, name) => page.locator(".app-nav").getByRole("button", { name, exact: true }).click();

(async () => {
  const browser = await launch();

  // 1. Job history then Verify with an empty queue: is the explanation visible?
  {
    const { context, page } = await open(browser, { url: URL, dsf: 2 });
    await nav(page, "Job history");
    await page.waitForTimeout(1000);
    await nav(page, "Verify");
    await page.waitForTimeout(1200);
    out.verifyAfterJobHistory = await page.evaluate(() => {
      const n = document.getElementById("scan-check-note");
      const q = n?.getBoundingClientRect();
      const sc = document.querySelector(".studio-controls-scroll");
      const scr = sc.getBoundingClientRect();
      return { note: n?.innerText || null, noteTop: q && Math.round(q.top), panelTop: Math.round(scr.top), panelBottom: Math.round(scr.bottom), noteVisibleInPanel: q ? q.top >= scr.top && q.bottom <= scr.bottom : null, scrollTop: Math.round(sc.scrollTop), toast: document.querySelector(".app-toast")?.innerText || null, liveRegionRole: n?.getAttribute("role") };
    });
    await shot(page, `res-${TAG}-verify-after-job-history-empty.png`);
    await context.close();
    save();
  }

  // 2. Paper size: Print page vs Settings vs Print Now
  {
    const { context, page } = await open(browser, { url: URL });
    const r = {};
    await nav(page, "Print Queue");
    await page.waitForTimeout(600);
    const paper = page.locator(".app-main select").filter({ hasText: "A4 Sheet" }).first();
    await paper.selectOption("Roll");
    await page.waitForTimeout(400);
    r.printPageNow = await paper.inputValue();
    r.settingsAfterPrintPageChange = await page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_settings") || "{}").paperSize ?? "(unset)");
    r.previewHead = await page.locator(".studio-preview-head").innerText();
    await nav(page, "Library");
    await page.waitForTimeout(300);
    await nav(page, "Print Queue");
    await page.waitForTimeout(600);
    r.printPageAfterLeavingAndReturning = await page.locator(".app-main select").filter({ hasText: "A4 Sheet" }).first().inputValue();
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".app");
    await page.waitForTimeout(600);
    r.printPageAfterReload = await page.locator(".app-main select").filter({ hasText: "A4 Sheet" }).first().inputValue();
    // now change in Settings and see whether the open Print page follows
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    await page.getByRole("tab", { name: "Printing" }).click();
    await page.waitForTimeout(300);
    const dlg = page.locator('[aria-modal="true"]');
    r.settingsButtons = await dlg.evaluate((d) => [...d.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.getAttribute("aria-label") || b.innerText).trim()).filter((t) => /save|apply|cancel|close|done/i.test(t)));
    const setSel = dlg.locator("select").filter({ hasText: "Letter" }).first();
    await setSel.selectOption("Letter");
    await page.waitForTimeout(300);
    r.settingsStoredBeforeClose = await page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_settings") || "{}").paperSize ?? "(unset)");
    const saveBtn = dlg.getByRole("button", { name: /save/i }).first();
    r.hasSaveButton = (await saveBtn.count()) > 0;
    if (r.hasSaveButton) { await saveBtn.click(); await page.waitForTimeout(500); }
    else { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
    r.settingsStoredAfter = await page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_settings") || "{}").paperSize ?? "(unset)");
    r.dialogStillOpen = await page.locator('[aria-modal="true"]').count();
    if (r.dialogStillOpen) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
    r.printPageAfterSettingsChange = await page.locator(".app-main select").filter({ hasText: "A4 Sheet" }).first().inputValue();
    out.paperSize = r;
    await context.close();
    save();
  }

  // 3. Inline field focus indicator + column resizer
  {
    const { context, page } = await open(browser, { url: URL, dsf: 2 });
    const name = page.locator('.lib-table input[aria-label^="Name of"]').first();
    const before = await name.evaluate((e) => { const cs = getComputedStyle(e); return { border: cs.borderTopColor + " " + cs.borderTopWidth, bg: cs.backgroundColor, outline: cs.outlineStyle + " " + cs.outlineWidth, cls: e.className }; });
    await page.locator(".lib-table tbody .lib-sku-edit, .lib-table tbody button").first().focus();
    await page.keyboard.press("Tab");
    const after = await page.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return { el: e.getAttribute("aria-label"), border: cs.borderTopColor + " " + cs.borderTopWidth, bg: cs.backgroundColor, outline: cs.outlineStyle + " " + cs.outlineWidth, boxShadow: cs.boxShadow, focusVisible: e.matches(":focus-visible") }; });
    await shot(page, `res-${TAG}-inline-field-focus.png`, { clip: { x: 460, y: 190, width: 560, height: 220 } });
    out.inlineFocus = { before, after };
    const rs = page.locator(".lib-column-resize").first();
    await rs.focus();
    const w0 = await page.evaluate(() => Math.round(document.querySelector(".lib-table thead th:nth-child(2)").getBoundingClientRect().width));
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
    const w1 = await page.evaluate(() => Math.round(document.querySelector(".lib-table thead th:nth-child(2)").getBoundingClientRect().width));
    out.resizerKeyboard = { before: w0, afterTwoArrowRight: w1, role: await rs.getAttribute("role"), ariaValueNow: await rs.getAttribute("aria-valuenow"), ring: await rs.evaluate((e) => getComputedStyle(e).outlineStyle + " " + getComputedStyle(e).outlineWidth) };
    await context.close();
    save();
  }

  // 4. Library at 1024 and 820: which columns exist, are the row actions reachable
  for (const vp of ["1024x768", "820x1180"]) {
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], dsf: 2 });
    out[`library-${vp}`] = await page.evaluate(() => {
      const wrap = document.querySelector(".ui-table-wrap");
      const ths = [...document.querySelectorAll(".lib-table thead th")].map((th) => ({ t: th.innerText.trim() || "(check)", w: Math.round(th.getBoundingClientRect().width), shown: getComputedStyle(th).display !== "none" }));
      const tr = document.querySelector(".lib-table tbody tr");
      const edit = tr.querySelector('button[aria-label^="Edit "]:not(.lib-sku-edit)');
      const allBtns = [...tr.querySelectorAll("button")].map((b) => ({ n: (b.getAttribute("aria-label") || b.innerText).trim().slice(0, 28), x: Math.round(b.getBoundingClientRect().x), w: Math.round(b.getBoundingClientRect().width) }));
      return { wrap: { clientW: wrap.clientWidth, scrollW: wrap.scrollWidth }, ths, editButton: edit ? { x: Math.round(edit.getBoundingClientRect().x), w: Math.round(edit.getBoundingClientRect().width) } : null, lastButtons: allBtns.slice(-5), rowH: Math.round(tr.getBoundingClientRect().height) };
    });
    await page.evaluate(() => { const w = document.querySelector(".ui-table-wrap"); w.scrollLeft = w.scrollWidth; });
    await page.waitForTimeout(200);
    await shot(page, `res-${TAG}-library-${vp}-scrolled-right.png`);
    await context.close();
    save();
  }

  // 5. Long text: long names in the Designer header, selection list, queue rows and Library card
  {
    const long = makeItems(12, { long: true });
    long[0].name = "Synthetic Extremely Long Equipment Name With Accessories Cage Rails Matte Box Wireless Follow Focus Bundle And Spare Batteries Kit Number One";
    long[0].sku = "SYN-VERY-LONG-SKU-IDENTIFIER-000000000001-REV-B";
    long[0].category = "Supercalifragilistic Category Name";
    for (const vp of ["1440x900", "390x844"]) {
      const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], touch: vp === "390x844", dsf: 2, storage: { babin_sticker_items: long } });
      await shot(page, `res-${TAG}-longtext-${vp}-library.png`);
      const r = {};
      r.library = await page.evaluate(() => ({ docX: document.documentElement.scrollWidth - document.documentElement.clientWidth, mainX: document.querySelector(".app-main").scrollWidth - document.querySelector(".app-main").clientWidth }));
      const designBtn = page.locator(".app-main").getByRole("button", { name: /^Design/ }).first();
      await designBtn.scrollIntoViewIfNeeded();
      await designBtn.click();
      await page.waitForTimeout(800);
      r.designer = await page.evaluate(() => {
        const t = document.querySelector(".app-subtitle");
        const h = [...document.querySelectorAll(".studio-controls h2, .studio-controls h3, .studio-controls [class*=name]")].filter((e) => e.getBoundingClientRect().width > 0).slice(0, 4).map((e) => ({ t: e.innerText.slice(0, 40), clientW: e.clientWidth, scrollW: e.scrollWidth, h: Math.round(e.getBoundingClientRect().height) }));
        const add = [...document.querySelectorAll(".app-main button")].find((b) => /Add \d+ to Print Queue/.test(b.innerText));
        return { subtitle: t ? { clientW: t.clientWidth, scrollW: t.scrollWidth, hasTitleAttr: Boolean(t.title) } : null, heads: h, docX: document.documentElement.scrollWidth - document.documentElement.clientWidth, controlsX: (() => { const sc = document.querySelector(".studio-controls-scroll"); return sc.scrollWidth - sc.clientWidth; })(), addInView: add ? add.getBoundingClientRect().bottom <= innerHeight : null };
      });
      await shot(page, `res-${TAG}-longtext-${vp}-designer.png`);
      await page.locator(".app-main").getByRole("button", { name: /Add \d+ to Print Queue/ }).click();
      await page.waitForTimeout(500);
      // toast vs primary action overlap
      r.toast = await page.evaluate(() => {
        const t = document.querySelector(".app-toast");
        if (!t) return null;
        const q = t.getBoundingClientRect();
        const hits = [...document.querySelectorAll(".app-main button, .app-nav button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && !(r.right < q.left || r.left > q.right || r.bottom < q.top || r.top > q.bottom); }).map((b) => (b.getAttribute("aria-label") || b.innerText).trim().slice(0, 30));
        return { rect: { x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.width), h: Math.round(q.height) }, text: t.innerText.slice(0, 200), coversButtons: hits, pointerEvents: getComputedStyle(t).pointerEvents };
      });
      await shot(page, `res-${TAG}-longtext-${vp}-toast.png`);
      const pq = page.locator(".app-nav").getByRole("button", { name: "Print Queue", exact: true });
      await pq.click();
      await page.waitForTimeout(900);
      r.print = await page.evaluate(() => {
        const sc = document.querySelector(".studio-controls-scroll");
        const rows = [...document.querySelectorAll(".app-main [class*=queue] li, .app-main .prt-row, .app-main .ui-rowcard")].filter((e) => e.getBoundingClientRect().width > 0);
        return { docX: document.documentElement.scrollWidth - document.documentElement.clientWidth, controlsX: sc.scrollWidth - sc.clientWidth, rowCount: rows.length, firstRow: rows[0] ? { h: Math.round(rows[0].getBoundingClientRect().height), w: Math.round(rows[0].getBoundingClientRect().width), scrollW: rows[0].scrollWidth, text: rows[0].innerText.replace(/\s+/g, " ").slice(0, 160) } : null, title: document.querySelector(".app-subtitle")?.innerText };
      });
      await shot(page, `res-${TAG}-longtext-${vp}-print.png`);
      out[`longtext-${vp}`] = r;
      await context.close();
      save();
    }
  }

  // 6. Print queue with the 12 test labels: panel order, scroll cost to Paper and to the queue list
  for (const vp of ["1440x900", "1920x1080", "390x844"]) {
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], touch: vp === "390x844", dsf: vp === "1920x1080" ? 1 : 2 });
    const pq = page.locator(".app-nav").getByRole("button", { name: "Print Queue", exact: true });
    await pq.click();
    await page.waitForTimeout(500);
    const add = page.getByRole("button", { name: "Add test labels" });
    await add.scrollIntoViewIfNeeded();
    await add.click();
    await page.waitForTimeout(1200);
    await page.evaluate(() => { document.querySelector(".studio-controls-scroll").scrollTop = 0; });
    await page.waitForTimeout(300);
    await shot(page, `res-${TAG}-print-with-queue-${vp}.png`);
    out[`print-with-queue-${vp}`] = await page.evaluate(() => {
      const sc = document.querySelector(".studio-controls-scroll");
      const top = sc.getBoundingClientRect().top;
      const heads = [...sc.querySelectorAll("h2,h3,summary")].filter((h) => h.getBoundingClientRect().width > 0).map((h) => `${h.innerText.trim().replace(/\s+/g, " ").slice(0, 34)}@${Math.round(h.getBoundingClientRect().top - top + sc.scrollTop)}`);
      const pb = [...document.querySelectorAll(".app-main button")].find((b) => /^Print \d+ Sticker/.test(b.innerText.trim()));
      const q = pb.getBoundingClientRect();
      const grid = getComputedStyle(document.querySelector(".studio-workspace")).gridTemplateColumns;
      const prev = document.querySelector(".studio-preview").getBoundingClientRect();
      return { grid, preview: { w: Math.round(prev.width), h: Math.round(prev.height) }, controls: { clientH: sc.clientHeight, scrollH: sc.scrollHeight, w: sc.clientWidth, pages: +(sc.scrollHeight / sc.clientHeight).toFixed(2) }, heads, printBtn: { text: pb.innerText.trim(), disabled: pb.disabled, y: Math.round(q.y), inView: q.bottom <= innerHeight, insideScroller: sc.contains(pb) }, subtitle: document.querySelector(".app-subtitle")?.innerText || null, navBadge: document.querySelector("#nav-count-print")?.innerText };
    });
    await context.close();
    save();
  }

  // 7. Short window (1280x600, a laptop with the taskbar and DevTools-less Electron chrome)
  {
    const { context, page } = await open(browser, { url: URL, viewport: { width: 1280, height: 600 }, storage: { babin_sticker_items: makeItems(40) } });
    const r = {};
    for (const name of ["Library", "Designer", "Print Queue"]) {
      await nav(page, name);
      await page.waitForTimeout(500);
      await shot(page, `res-${TAG}-1280x600-${name.toLowerCase().replace(/\s/g, "-")}.png`);
      r[name] = await page.evaluate(() => {
        const prim = [...document.querySelectorAll(".app-main .ui-btn-primary")].filter((b) => b.getBoundingClientRect().width > 0).map((b) => ({ t: b.innerText.trim().slice(0, 30), inView: b.getBoundingClientRect().bottom <= innerHeight }));
        const wrap = document.querySelector(".ui-table-wrap");
        const sc = document.querySelector(".studio-controls-scroll");
        const navEl = document.querySelector(".app-nav");
        return { prim, tableVisibleH: wrap?.clientHeight ?? null, controlsVisibleH: sc?.clientHeight ?? null, navScroll: `${navEl.clientHeight}/${navEl.scrollHeight}`, appY: document.querySelector(".app").scrollHeight - document.querySelector(".app").clientHeight };
      });
    }
    out["short-1280x600"] = r;
    await context.close();
    save();
  }

  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => {
  console.error(e);
  save();
  process.exit(1);
});
