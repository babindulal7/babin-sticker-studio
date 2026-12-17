// Navigation: sidebar collapse (issue #79), shortcuts, focus on page change, remembered page, More sheet.
const fs = require("fs");
const path = require("path");
const { launch, open, shot, metrics, VIEWPORTS, OUT, MAIN, PR92 } = require("./lib.cjs");
const URL = process.argv[2] === "pr92" ? PR92 : MAIN;
const TAG = process.argv[2] === "pr92" ? "pr92" : "main";
const out = {};
const active = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a ? `${a.tagName.toLowerCase()}${a.id ? "#" + a.id : ""}.${typeof a.className === "string" ? a.className.slice(0, 40) : ""} "${(a.getAttribute("aria-label") || a.innerText || "").trim().slice(0, 30)}"` : null;
  });
const side = (page) =>
  page.evaluate(() => {
    const app = document.querySelector(".app");
    const s = document.querySelector(".app-side").getBoundingClientRect();
    const t = document.querySelector(".app-side-toggle");
    const labels = [...document.querySelectorAll(".app-nav-item .app-nav-label")].map((l) => getComputedStyle(l).display);
    return {
      nav: app.dataset.nav,
      collapsedAttr: app.dataset.desktopCollapsed || null,
      sideW: Math.round(s.width),
      toggle: t ? { label: t.getAttribute("aria-label"), visible: t.getBoundingClientRect().width > 0 } : null,
      labelsShown: labels.filter((d) => d !== "none").length,
      ls: { "bsa.ui.navCollapsed": localStorage.getItem("bsa.ui.navCollapsed"), babin_sticker_nav_collapsed: localStorage.getItem("babin_sticker_nav_collapsed") },
      mainW: Math.round(document.querySelector(".app-main").getBoundingClientRect().width),
    };
  });

(async () => {
  const browser = await launch();

  // ---- A. collapse at three desktop widths
  for (const vp of ["1280x800", "1440x900", "1920x1080"]) {
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], dsf: vp === "1440x900" ? 2 : 1 });
    const r = { before: await side(page) };
    await page.locator(".app-side-toggle").click();
    await page.waitForTimeout(300);
    r.afterCollapse = await side(page);
    r.focusAfterCollapse = await active(page);
    await shot(page, `nav-${TAG}-${vp}-collapsed-library.png`);
    // tooltips/names while collapsed
    r.collapsedNames = await page.evaluate(() => [...document.querySelectorAll(".app-nav-item")].map((b) => ({ name: b.getAttribute("aria-label"), title: b.title, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) })));
    // visit each page collapsed
    for (const name of ["Designer", "Print Queue", "Production"]) {
      await page.locator(".app-nav").getByRole("button", { name, exact: true }).click();
      await page.waitForTimeout(400);
      r[`collapsed-${name}`] = await side(page);
      if (vp === "1440x900") await shot(page, `nav-${TAG}-${vp}-collapsed-${name.toLowerCase().replace(/\s/g, "-")}.png`);
    }
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".app");
    r.afterReload = await side(page);
    r.pageAfterReload = await page.locator("#page-title").innerText();
    await page.locator(".app-side-toggle").click();
    await page.waitForTimeout(300);
    r.afterExpand = await side(page);
    // collapse, then shrink to tablet and grow back
    await page.locator(".app-side-toggle").click();
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.waitForTimeout(300);
    r.collapsedThen1100 = await side(page);
    await page.setViewportSize(VIEWPORTS[vp]);
    await page.waitForTimeout(300);
    r.backToDesktop = await side(page);
    out[`collapse-${vp}`] = r;
    await context.close();
  }

  // ---- B. shortcuts, focus and remembered page (1440)
  {
    const { context, page } = await open(browser, { url: URL });
    const r = {};
    await page.locator("body").click({ position: { x: 700, y: 30 } });
    for (const [key, want] of [["Alt+2", "Designer"], ["Alt+3", "Print Queue"], ["Alt+4", "Import"], ["Alt+5", "Production"], ["Alt+1", "Library"]]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(350);
      r[key] = { title: await page.locator("#page-title").innerText(), want, focus: await active(page) };
    }
    // bare "/" (what the header hint advertises) vs Ctrl+/
    await page.locator(".app-header").click({ position: { x: 300, y: 30 } });
    await page.keyboard.press("/");
    await page.waitForTimeout(300);
    r.slashOpensDialog = (await page.locator('[aria-modal="true"]').count()) > 0;
    await page.keyboard.press("Control+/");
    await page.waitForTimeout(300);
    r.ctrlSlashOpensDialog = (await page.locator('[aria-modal="true"]').count()) > 0;
    r.quickScanHint = await page.evaluate(() => {
      const b = document.querySelector(".app-quickscan");
      return { title: b.title, keyshortcuts: b.getAttribute("aria-keyshortcuts"), kbd: b.querySelector("kbd")?.innerText };
    });
    await shot(page, `nav-${TAG}-quickscan-open.png`);
    r.quickScanDialogText = (await page.locator('[aria-modal="true"]').innerText().catch(() => "")).slice(0, 400);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    r.afterEscapeDialogs = await page.locator('[aria-modal="true"]').count();
    r.focusAfterQuickScanEsc = await active(page);
    await page.keyboard.press("Control+,");
    await page.waitForTimeout(300);
    r.ctrlCommaOpensSettings = (await page.locator('[aria-modal="true"]').count()) > 0;
    // Alt+3 while a dialog is open must be ignored
    await page.keyboard.press("Alt+3");
    await page.waitForTimeout(200);
    r.altWhileDialogTitle = await page.locator("#page-title").innerText();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    r.focusAfterSettingsEsc = await active(page);
    // remembered page
    await page.keyboard.press("Alt+5");
    await page.waitForTimeout(500);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".app");
    await page.waitForTimeout(400);
    r.rememberedAfterReload = await page.locator("#page-title").innerText();
    r.focusAfterReload = await active(page);
    // section entries: Job history then Verify
    for (const name of ["Job history", "Verify"]) {
      await page.locator(".app-nav").getByRole("button", { name, exact: true }).click();
      await page.waitForTimeout(900);
      r[`section-${name}`] = {
        title: await page.locator("#page-title").innerText(),
        current: await page.evaluate(() => [...document.querySelectorAll('.app-nav [aria-current="page"]')].map((e) => e.getAttribute("aria-label"))),
        focus: await active(page),
        openDetails: await page.evaluate(() => [...document.querySelectorAll(".app-main details[open] > summary")].map((s) => s.innerText.trim().replace(/\s+/g, " ").slice(0, 60))),
        allDetails: await page.evaluate(() => [...document.querySelectorAll(".app-main details > summary")].map((s) => s.innerText.trim().replace(/\s+/g, " ").slice(0, 60))),
        controlsScrollTop: await page.evaluate(() => Math.round(document.querySelector(".studio-controls-scroll")?.scrollTop || 0)),
      };
      await shot(page, `nav-${TAG}-section-${name.toLowerCase().replace(/\s/g, "-")}.png`);
    }
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".app");
    await page.waitForTimeout(600);
    r.afterReloadFromVerify = {
      title: await page.locator("#page-title").innerText(),
      openDetails: await page.evaluate(() => [...document.querySelectorAll(".app-main details[open] > summary")].map((s) => s.innerText.trim().replace(/\s+/g, " ").slice(0, 60))),
      controlsScrollTop: await page.evaluate(() => Math.round(document.querySelector(".studio-controls-scroll")?.scrollTop || 0)),
    };
    // brand button
    await page.locator(".app-brand").click();
    await page.waitForTimeout(300);
    r.brandGoesTo = await page.locator("#page-title").innerText();
    // skip link
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".app");
    await page.keyboard.press("Tab");
    r.firstTab = await active(page);
    await shot(page, `nav-${TAG}-skiplink-focus.png`);
    await page.keyboard.press("Enter");
    r.afterSkip = await active(page);
    out.shortcuts = r;
    await context.close();
  }

  // ---- C. phone bar + More sheet
  {
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS["390x844"], touch: true, dsf: 2 });
    const r = {};
    r.bar = await page.evaluate(() =>
      [...document.querySelectorAll(".app-nav button")]
        .filter((b) => b.getBoundingClientRect().width > 0)
        .map((b) => {
          const q = b.getBoundingClientRect();
          return { name: b.getAttribute("aria-label"), w: Math.round(q.width), h: Math.round(q.height), fontSize: getComputedStyle(b).fontSize, current: b.getAttribute("aria-current") || b.dataset.current || null };
        })
    );
    await page.locator(".app-nav-more").click();
    await page.waitForTimeout(400);
    await shot(page, `nav-${TAG}-390-more-sheet.png`);
    r.more = await page.evaluate(() => {
      const d = document.querySelector('[aria-modal="true"]');
      const q = d.getBoundingClientRect();
      return { rect: { x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.width), h: Math.round(q.height) }, items: [...d.querySelectorAll(".app-more-item")].map((b) => ({ t: b.innerText.trim(), h: Math.round(b.getBoundingClientRect().height) })), role: d.getAttribute("role"), label: d.getAttribute("aria-label") || d.getAttribute("aria-labelledby") };
    });
    r.focusInMore = await active(page);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    r.focusAfterMoreEsc = await active(page);
    await page.locator(".app-nav-more").click();
    await page.getByRole("dialog").getByRole("button", { name: "Production" }).click();
    await page.waitForTimeout(500);
    r.afterProduction = { title: await page.locator("#page-title").innerText(), moreCurrent: await page.evaluate(() => document.querySelector(".app-nav-more").dataset.current || null), focus: await active(page) };
    await shot(page, `nav-${TAG}-390-production.png`);
    await page.locator(".app-nav-more").click();
    await page.getByRole("dialog").getByRole("button", { name: "Job history" }).click();
    await page.waitForTimeout(900);
    r.afterJobHistory = { title: await page.locator("#page-title").innerText(), moreCurrent: await page.evaluate(() => document.querySelector(".app-nav-more").dataset.current || null), current: await page.evaluate(() => [...document.querySelectorAll('.app-nav [aria-current="page"]')].map((e) => e.getAttribute("aria-label"))) };
    await shot(page, `nav-${TAG}-390-job-history.png`);
    await page.locator(".app-nav").getByRole("button", { name: "Verify", exact: true }).click();
    await page.waitForTimeout(900);
    r.afterVerify = { title: await page.locator("#page-title").innerText(), current: await page.evaluate(() => [...document.querySelectorAll('.app-nav [aria-current="page"]')].map((e) => e.getAttribute("aria-label"))) };
    await shot(page, `nav-${TAG}-390-verify.png`);
    r.headerTools = await page.evaluate(() => [...document.querySelectorAll(".app-tools > *")].filter((b) => b.getBoundingClientRect().width > 0).map((b) => ({ name: b.getAttribute("aria-label") || b.innerText, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) })));
    out.phone = r;
    await context.close();
  }

  fs.writeFileSync(path.join(OUT, `03-nav-${TAG}.json`), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => {
  console.error(e);
  fs.writeFileSync(path.join(OUT, `03-nav-${TAG}.partial.json`), JSON.stringify(out, null, 1));
  process.exit(1);
});
