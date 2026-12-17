// Designer panel scroll cost, Library table sizing/density/states, and click/scroll friction for three tasks.
const fs = require("fs");
const path = require("path");
const { launch, open, shot, makeItems, VIEWPORTS, OUT, MAIN, PR92 } = require("./lib.cjs");
const URL = process.argv[2] === "pr92" ? PR92 : MAIN;
const TAG = process.argv[2] === "pr92" ? "pr92" : "main";
const out = {};
const save = () => fs.writeFileSync(path.join(OUT, `05-designer-library-${TAG}.json`), JSON.stringify(out, null, 1));

async function designerMeasure(page) {
  return page.evaluate(() => {
    const r = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const sc = document.querySelector(".studio-controls-scroll");
    const scTop = sc.getBoundingClientRect().top;
    const sections = [...sc.querySelectorAll("h2, h3, summary")].filter((h) => h.getBoundingClientRect().width > 0).map((h) => ({ t: `${h.tagName}:${h.innerText.trim().replace(/\s+/g, " ").slice(0, 40)}`, offset: Math.round(h.getBoundingClientRect().top - scTop + sc.scrollTop) }));
    const find = (re) => [...document.querySelectorAll(".app-main button")].find((b) => re.test(b.innerText) && b.getBoundingClientRect().width > 0);
    const add = find(/Add \d+ to Print Queue/);
    const print = find(/Print Now/);
    const qty = document.querySelector('.app-main input[aria-label="Sticker quantity"]');
    const kids = [...document.querySelector(".app-main").children].map((c) => `${c.tagName.toLowerCase()}.${c.className}`);
    const top = document.querySelector(".app-main").firstElementChild;
    const cols = top ? [...top.children].map((c) => ({ el: `${c.tagName.toLowerCase()}.${typeof c.className === "string" ? c.className.slice(0, 50) : ""}`, rect: r(c) })) : [];
    return {
      mainChildren: kids,
      columns: cols,
      gridTemplate: top ? getComputedStyle(top).gridTemplateColumns : null,
      controls: { clientH: sc.clientHeight, scrollH: sc.scrollHeight, rect: r(sc), pages: +(sc.scrollHeight / sc.clientHeight).toFixed(2) },
      sections,
      addBtn: add && { rect: r(add), text: add.innerText.trim(), insideScroller: sc.contains(add), position: getComputedStyle(add.parentElement).position },
      printNow: print && { rect: r(print), insideScroller: sc.contains(print) },
      qtyOffset: qty ? Math.round(qty.getBoundingClientRect().top - scTop + sc.scrollTop) : null,
      preview: r(document.querySelector(".studio-preview")),
      sticker: r(document.querySelector(".studio-preview-scroll svg")),
      header: { title: document.getElementById("page-title").innerText, subtitle: document.querySelector(".app-subtitle")?.innerText },
    };
  });
}

(async () => {
  const browser = await launch();

  // ---------- A. Designer at desktop widths, opened from the Library with 3 selected items
  for (const vp of ["1280x800", "1440x900", "1920x1080", "1024x768"]) {
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], dsf: vp === "1920x1080" ? 1 : 1, storage: { babin_sticker_items: makeItems(40, { long: true }) } });
    const r = {};
    // direct nav (nothing chosen)
    await page.locator(".app-nav").getByRole("button", { name: "Designer", exact: true }).click();
    await page.waitForTimeout(600);
    r.direct = await designerMeasure(page);
    // via library selection of 3 rows
    await page.locator(".app-nav").getByRole("button", { name: "Library", exact: true }).click();
    await page.waitForTimeout(500);
    const checks = page.locator(".lib-table tbody input[type=checkbox]");
    for (let i = 0; i < 3; i += 1) await checks.nth(i).check({ force: true });
    await page.waitForTimeout(300);
    r.bulkBar = await page.evaluate(() => [...document.querySelectorAll(".lib-bulk button, .lib-dock button")].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.innerText.trim().replace(/\s+/g, " ")));
    await shot(page, `des-${TAG}-${vp}-library-3-selected.png`);
    const design = page.locator(".lib-bulk, .lib-dock").getByRole("button", { name: /Design/ }).first();
    if (await design.count()) {
      await design.click();
      await page.waitForTimeout(800);
      r.fromLibrary = await designerMeasure(page);
      r.leftPanel = await page.evaluate(() => {
        const side = document.querySelector(".app-main aside, .app-main [class*=batch], .app-main [class*=selected]");
        return side ? { cls: side.className, text: side.innerText.trim().replace(/\s+/g, " ").slice(0, 300), w: Math.round(side.getBoundingClientRect().width), h: Math.round(side.getBoundingClientRect().height), scrollH: side.scrollHeight } : null;
      });
      await shot(page, `des-${TAG}-${vp}-designer-3-selected.png`);
      // scroll the controls to the bottom and capture
      await page.evaluate(() => { const sc = document.querySelector(".studio-controls-scroll"); sc.scrollTop = sc.scrollHeight; });
      await page.waitForTimeout(300);
      await shot(page, `des-${TAG}-${vp}-designer-controls-bottom.png`);
      // wheel ticks (100px each) to bring Quantity into view
      r.wheelTicksToQuantity = r.fromLibrary.qtyOffset != null ? Math.max(0, Math.ceil((r.fromLibrary.qtyOffset - r.fromLibrary.controls.clientH + 60) / 100)) : null;
    } else r.fromLibraryError = "no Design button in bulk bar";
    out[`designer-${vp}`] = r;
    save();
    await context.close();
  }

  // ---------- B. Library table: columns, density, fit, states
  for (const vp of ["1280x800", "1440x900", "1920x1080"]) {
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], storage: { babin_sticker_items: makeItems(40, { long: true }) } });
    const tableInfo = () =>
      page.evaluate(() => {
        const wrap = document.querySelector(".ui-table-wrap");
        const table = wrap.querySelector("table");
        const ths = [...table.querySelectorAll("thead th")].map((th) => ({ t: th.innerText.trim().replace(/\s+/g, " ") || "(check)", w: Math.round(th.getBoundingClientRect().width) }));
        const rows = [...table.querySelectorAll("tbody tr")];
        const hs = rows.slice(0, 10).map((tr) => Math.round(tr.getBoundingClientRect().height));
        const wr = wrap.getBoundingClientRect();
        const headH = table.querySelector("thead").getBoundingClientRect().height;
        const fully = rows.filter((tr) => { const b = tr.getBoundingClientRect(); return b.top >= wr.top + headH - 1 && b.bottom <= wr.bottom + 1; }).length;
        const skuCells = rows.slice(0, 40).map((tr) => { const td = tr.children[1]; const range = document.createRange(); range.selectNodeContents(td); return { cell: Math.round(td.getBoundingClientRect().width), text: Math.round(range.getBoundingClientRect().width) }; });
        const maxSkuText = Math.max(...skuCells.map((s) => s.text));
        const nameInputs = rows.slice(0, 40).map((tr) => tr.querySelector('input[aria-label^="Name of"]')).filter(Boolean);
        const truncatedNames = nameInputs.filter((i) => i.scrollWidth - i.clientWidth > 2).length;
        const thead = table.querySelector("thead");
        return { wrap: { clientW: wrap.clientWidth, scrollW: wrap.scrollWidth, clientH: wrap.clientHeight, scrollH: wrap.scrollHeight }, tableW: Math.round(table.getBoundingClientRect().width), ths, rowHeights: hs, rowsFullyVisible: fully, skuCol: { cellW: skuCells[0]?.cell, maxTextW: maxSkuText }, truncatedNames: `${truncatedNames}/${nameInputs.length}`, theadPosition: getComputedStyle(thead.querySelector("th")).position + "/" + getComputedStyle(thead).position, density: document.querySelector(".lib-density-select")?.value };
      });
    const r = { default: await tableInfo() };
    for (const d of ["compact", "comfortable", "standard"]) {
      await page.locator(".app-main .lib-density-select").first().selectOption(d);
      await page.waitForTimeout(300);
      r[`density-${d}`] = await tableInfo();
      if (vp === "1440x900") await shot(page, `lib-${TAG}-${vp}-density-${d}.png`);
    }
    await page.locator(".app-main .lib-density-select").first().selectOption("compact");
    await page.locator(".app-main").getByRole("button", { name: "Fit columns" }).click();
    await page.waitForTimeout(400);
    r.fitCompact = await tableInfo();
    await shot(page, `lib-${TAG}-${vp}-fit-compact.png`);
    // scroll the table and check the header stays
    await page.evaluate(() => { document.querySelector(".ui-table-wrap").scrollTop = 1200; });
    await page.waitForTimeout(200);
    r.headerAfterScroll = await page.evaluate(() => { const th = document.querySelector(".lib-table thead th"); const w = document.querySelector(".ui-table-wrap"); return { thTop: Math.round(th.getBoundingClientRect().top), wrapTop: Math.round(w.getBoundingClientRect().top) }; });
    await shot(page, `lib-${TAG}-${vp}-scrolled.png`);
    // Columns menu
    await page.locator(".app-main").getByRole("button", { name: "Columns" }).click();
    await page.waitForTimeout(300);
    r.columnsMenu = await page.evaluate(() => { const m = document.querySelector('[role=menu], [role=dialog], .ui-menu, details[open] .lib-columns, [class*=columns]'); return m ? m.innerText.trim().replace(/\s+/g, " ").slice(0, 300) : null; });
    await shot(page, `lib-${TAG}-${vp}-columns-menu.png`);
    await page.keyboard.press("Escape");
    // column resize handles
    r.resizers = await page.evaluate(() => [...document.querySelectorAll(".lib-table thead [role=separator], .lib-table thead [class*=resiz]")].map((e) => ({ cls: e.className, label: e.getAttribute("aria-label"), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), tabindex: e.getAttribute("tabindex") })));
    await page.locator(".app-main").getByRole("button", { name: "Reset layout" }).click();
    await page.waitForTimeout(300);
    // no-match search
    await page.locator('.app-main input[aria-label="Search library"], .app-main input[placeholder^="Search"]').first().fill("zzzz-no-such-item");
    await page.waitForTimeout(500);
    r.noMatch = await page.evaluate(() => document.querySelector(".lib-scroll")?.innerText.trim().replace(/\s+/g, " ").slice(0, 300));
    await shot(page, `lib-${TAG}-${vp}-no-match.png`);
    out[`library-${vp}`] = r;
    save();
    await context.close();
  }
  // empty library and unreadable data
  {
    const { context, page } = await open(browser, { url: URL, dsf: 2, storage: { babin_sticker_items: [] } });
    out["library-empty"] = await page.evaluate(() => document.querySelector(".app-main").innerText.trim().replace(/\s+/g, " ").slice(0, 500));
    await shot(page, `lib-${TAG}-empty-library.png`);
    await context.close();
    const ctx2 = await browser.newContext({ viewport: VIEWPORTS["1440x900"] });
    await ctx2.addInitScript(() => { try { localStorage.setItem("babin_sticker_items", "{not json"); } catch (e) {} });
    const p2 = await ctx2.newPage();
    await p2.goto(URL, { waitUntil: "networkidle" });
    await p2.waitForTimeout(800);
    out["load-error"] = await p2.evaluate(() => document.body.innerText.trim().replace(/\s+/g, " ").slice(0, 500));
    await p2.screenshot({ path: path.join(OUT, `lib-${TAG}-load-error.png`) });
    await ctx2.close();
    save();
  }

  // ---------- C. Friction
  {
    const { context, page } = await open(browser, { url: URL, dsf: 2 });
    const f = {};
    let clicks = 0;
    const click = async (loc) => { await loc.click(); clicks += 1; await page.waitForTimeout(450); };
    // (a) single label: pick item -> choose size -> add to queue -> reach Print
    await click(page.locator(".app-main").getByRole("button", { name: "Design", exact: true }).first().or(page.locator('.app-main button[aria-label^="Design"]').first()));
    f.a_afterDesign = { title: await page.locator("#page-title").innerText(), subtitle: await page.locator(".app-subtitle").innerText() };
    await click(page.locator(".app-main").getByRole("button", { name: /Lens \/ monitor/ }).first());
    await click(page.locator(".app-main").getByRole("button", { name: /Add \d+ to Print Queue/ }));
    f.a_toast = await page.locator(".app-toast").first().innerText().catch(() => null);
    f.a_pageAfterAdd = await page.locator("#page-title").innerText();
    await click(page.locator(".app-nav").getByRole("button", { name: "Print Queue", exact: true }));
    f.a_print = await page.evaluate(() => { const b = [...document.querySelectorAll(".app-main button")].find((x) => /^Print \d+ Sticker/.test(x.innerText.trim())); const q = b.getBoundingClientRect(); return { text: b.innerText.trim(), disabled: b.disabled, inView: q.bottom <= window.innerHeight && q.top >= 0, y: Math.round(q.y), blocker: document.querySelector(".prt-foot, .studio-controls > :last-child")?.innerText.trim().replace(/\s+/g, " ").slice(0, 200) }; });
    f.a_clicksToPrintButton = clicks;
    await shot(page, `fr-${TAG}-a-print-ready.png`);
    // alternative shortest path: Library row "Add to queue" then Print Queue
    f.a_alt = "Library row 'Add ... to print queue' button (off-screen at 1440 default layout, x>=1724) + Print Queue nav = 2 clicks + horizontal scroll";
    // (b) change paper size on the Print page
    f.b = await page.evaluate(() => {
      const sc = document.querySelector(".studio-controls-scroll");
      const sel = [...document.querySelectorAll(".app-main select")].find((s) => /A4 Sheet/.test(s.innerText));
      const q = sel.getBoundingClientRect();
      const lab = sel.closest("label, .ui-field")?.innerText.trim().replace(/\s+/g, " ").slice(0, 60);
      return { label: lab, options: [...sel.options].map((o) => o.text), offsetInPanel: Math.round(q.top - sc.getBoundingClientRect().top + sc.scrollTop), panelClientH: sc.clientHeight, panelScrollH: sc.scrollHeight, inViewWithoutScroll: q.bottom <= window.innerHeight && q.top >= 0, value: sel.value };
    });
    f.b.scrollNeededPx = Math.max(0, f.b.offsetInPanel - f.b.panelClientH + 44);
    // change it on the print page and see whether Settings follows
    const paperSel = page.locator(".app-main select").filter({ hasText: "A4 Sheet" }).first();
    await paperSel.scrollIntoViewIfNeeded();
    await shot(page, `fr-${TAG}-b-paper-on-print-page.png`);
    await paperSel.selectOption({ index: 1 });
    await page.waitForTimeout(400);
    f.b.afterChangeOnPrintPage = await paperSel.inputValue();
    f.b.settingsStored = await page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_settings") || "{}").paperSize ?? null);
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    await page.waitForTimeout(300);
    await page.getByRole("tab", { name: "Printing" }).click();
    await page.waitForTimeout(400);
    f.b.settingsPrintingTab = await page.evaluate(() => {
      const d = document.querySelector('[aria-modal="true"]');
      const body = [...d.querySelectorAll("*")].find((e) => e.scrollHeight - e.clientHeight > 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      const heads = [...d.querySelectorAll("h2,h3,h4,legend,summary,.ui-label,label")].filter((h) => h.getBoundingClientRect().width > 0).map((h) => ({ t: h.innerText.trim().replace(/\s+/g, " ").slice(0, 50), off: Math.round(h.getBoundingClientRect().top - (body || d).getBoundingClientRect().top + (body ? body.scrollTop : 0)) }));
      const paper = [...d.querySelectorAll("select, [role=radiogroup], .ui-seg")].map((e) => ({ tag: e.tagName, label: e.getAttribute("aria-label"), text: e.innerText.trim().replace(/\s+/g, " ").slice(0, 80), value: e.value }));
      return { scroller: body ? { cls: body.className, clientH: body.clientHeight, scrollH: body.scrollHeight } : null, heads, controls: paper.slice(0, 12), dialog: (({ width, height }) => ({ w: Math.round(width), h: Math.round(height) }))(d.getBoundingClientRect()) };
    });
    await shot(page, `fr-${TAG}-b-settings-printing-top.png`);
    // (c) cutter calibration: scroll the printing tab to it
    f.c = await page.evaluate(() => {
      const d = document.querySelector('[aria-modal="true"]');
      const body = [...d.querySelectorAll("*")].find((e) => e.scrollHeight - e.clientHeight > 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      const hit = [...d.querySelectorAll("h2,h3,h4,summary,legend,button,strong,p")].filter((e) => /cutter/i.test(e.innerText) && e.getBoundingClientRect().width > 0).map((e) => ({ tag: e.tagName, t: e.innerText.trim().replace(/\s+/g, " ").slice(0, 70), off: Math.round(e.getBoundingClientRect().top - (body || d).getBoundingClientRect().top + (body ? body.scrollTop : 0)) }));
      const cal = [...d.querySelectorAll("h2,h3,h4,summary,legend")].filter((e) => /calibrat/i.test(e.innerText)).map((e) => ({ tag: e.tagName, t: e.innerText.trim().replace(/\s+/g, " ").slice(0, 70), off: Math.round(e.getBoundingClientRect().top - (body || d).getBoundingClientRect().top + (body ? body.scrollTop : 0)) }));
      return { cutterMentions: hit.slice(0, 10), calibrationHeads: cal, scroller: body ? { clientH: body.clientHeight, scrollH: body.scrollHeight } : null };
    });
    await page.evaluate(() => { const d = document.querySelector('[aria-modal="true"]'); const body = [...d.querySelectorAll("*")].find((e) => e.scrollHeight - e.clientHeight > 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)); if (body) body.scrollTop = body.scrollHeight; });
    await page.waitForTimeout(300);
    await shot(page, `fr-${TAG}-c-settings-printing-bottom.png`);
    await page.keyboard.press("Escape");
    // is "calibration" findable from Quick Scan or the print page?
    await page.waitForTimeout(300);
    f.c.printPageMentions = await page.evaluate(() => [...document.querySelectorAll(".app-main *")].filter((e) => e.children.length === 0 && /calibrat/i.test(e.innerText || "")).map((e) => `${e.tagName}:${e.innerText.trim().slice(0, 90)}`).slice(0, 8));
    out.friction = f;
    save();
    await context.close();
  }

  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => {
  console.error(e);
  save();
  process.exit(1);
});
