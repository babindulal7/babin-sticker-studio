// Dialogs and menus: size vs viewport, Escape, focus trap and focus return, clipping. Plus fresh "Verify" entry.
const fs = require("fs");
const path = require("path");
const { launch, open, shot, VIEWPORTS, OUT, MAIN, PR92 } = require("./lib.cjs");
const URL = process.argv[2] === "pr92" ? PR92 : MAIN;
const TAG = process.argv[2] === "pr92" ? "pr92" : "main";
const VPS = (process.argv[3] || "1280x800,1024x768,390x844").split(",");
const out = {};

const active = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a ? `${a.tagName.toLowerCase()}.${typeof a.className === "string" ? a.className.slice(0, 40) : ""} "${(a.getAttribute("aria-label") || a.innerText || "").trim().replace(/\s+/g, " ").slice(0, 30)}"` : null;
  });

async function go(page, name) {
  const inNav = page.locator(".app-nav").getByRole("button", { name, exact: true });
  if (await inNav.isVisible()) await inNav.click();
  else {
    await page.locator(".app-nav-more").click();
    await page.getByRole("dialog").getByRole("button", { name }).click();
  }
  await page.waitForTimeout(500);
}

async function popupInfo(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pick = [...document.querySelectorAll('[aria-modal="true"], [role="menu"], [role="listbox"], .ui-menu, .ui-popover')].filter((e) => e.getBoundingClientRect().width > 0);
    return pick.map((d) => {
      const q = d.getBoundingClientRect();
      const body = d.querySelector(".ui-modal-body") || d;
      const closeBtn = d.querySelector('[aria-label*="lose"]');
      const btns = [...d.querySelectorAll("button, select, input, a[href], summary, [role=tab], [role=menuitem]")].filter((b) => b.getBoundingClientRect().width > 0 && !(b.tagName === "INPUT" && b.type === "file"));
      const small = btns
        .map((b) => {
          let r = b.getBoundingClientRect();
          if (b.tagName === "INPUT" && (b.type === "checkbox" || b.type === "radio") && b.closest("label")) r = b.closest("label").getBoundingClientRect();
          return { n: (b.getAttribute("aria-label") || b.innerText || b.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) };
        })
        .filter((b) => Math.min(b.w, b.h) < 44);
      const unnamed = btns.filter((b) => {
        if (b.tagName !== "BUTTON") return false;
        return !(b.getAttribute("aria-label") || b.innerText.trim() || b.title || b.getAttribute("aria-labelledby"));
      }).length;
      return {
        role: d.getAttribute("role"),
        cls: typeof d.className === "string" ? d.className.slice(0, 50) : "",
        name: d.getAttribute("aria-label") || (d.getAttribute("aria-labelledby") && document.getElementById(d.getAttribute("aria-labelledby"))?.innerText) || null,
        rect: { x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.width), h: Math.round(q.height) },
        outside: q.left < -1 || q.top < -1 || q.right > vw + 1 || q.bottom > vh + 1,
        bodyScroll: { clientH: body.clientHeight, scrollH: body.scrollHeight, clientW: body.clientWidth, scrollW: body.scrollWidth },
        innerXScroll: [...d.querySelectorAll("*")].filter((e) => e.scrollWidth - e.clientWidth > 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowX) && e.getBoundingClientRect().width > 0).map((e) => `${e.tagName.toLowerCase()}.${typeof e.className === "string" ? e.className.slice(0, 30) : ""} ${e.clientWidth}/${e.scrollWidth}`).slice(0, 5),
        hasClose: Boolean(closeBtn),
        controls: btns.length,
        small: small.slice(0, 12),
        smallCount: small.length,
        unnamed,
        footerInView: (() => {
          const f = d.querySelector(".ui-modal-footer");
          if (!f) return null;
          const r = f.getBoundingClientRect();
          return r.bottom <= vh + 1 && r.top >= 0;
        })(),
      };
    });
  });
}

async function trapCheck(page, presses = 40) {
  let escaped = 0;
  const seen = new Set();
  for (let i = 0; i < presses; i += 1) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const a = document.activeElement;
      const d = [...document.querySelectorAll('[aria-modal="true"]')].pop();
      const cs = a ? getComputedStyle(a) : null;
      return { inside: Boolean(d && a && d.contains(a)), id: a ? `${a.tagName}:${(a.getAttribute("aria-label") || a.innerText || a.name || "").trim().slice(0, 20)}` : "", outline: cs ? `${cs.outlineStyle} ${cs.outlineWidth}` : "", focusVisible: a ? a.matches(":focus-visible") : false, boxShadow: cs ? cs.boxShadow !== "none" : false };
    });
    if (!r.inside) escaped += 1;
    seen.add(r.id);
    if (r.focusVisible && r.outline.startsWith("none") && !r.boxShadow) seen.add("NO-RING:" + r.id);
  }
  return { escaped, distinct: seen.size, noRing: [...seen].filter((s) => s.startsWith("NO-RING")) };
}

async function probe(page, key, opener, { shotName, escCloses = true } = {}) {
  const r = {};
  try {
    await opener();
    await page.waitForTimeout(450);
    r.popups = await popupInfo(page);
    r.focusOnOpen = await active(page);
    if (shotName) await shot(page, shotName);
    if (r.popups.some((p) => p.role === "dialog" || p.cls.includes("ui-modal"))) r.trap = await trapCheck(page);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(350);
    r.openAfterEsc = (await popupInfo(page)).length;
    if (r.openAfterEsc) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      r.openAfterSecondEsc = (await popupInfo(page)).length;
    }
    r.focusAfterEsc = await active(page);
  } catch (e) {
    r.error = String(e).split("\n")[0].slice(0, 250);
    await page.keyboard.press("Escape").catch(() => {});
    await page.keyboard.press("Escape").catch(() => {});
  }
  out[key] = r;
}

(async () => {
  const browser = await launch();
  for (const vp of VPS) {
    const touch = VIEWPORTS[vp].width < 1024;
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], touch });
    const k = (n) => `${TAG}-${vp}-${n}`;
    const s = (n) => `dlg-${TAG}-${vp}-${n}.png`;
    const mainBtn = (name, exact = false) => page.locator(".app-main").getByRole("button", { name, exact }).first();

    // header dialogs
    await probe(page, k("quick-scan"), () => page.locator(".app-quickscan").click(), { shotName: s("quick-scan") });
    await probe(page, k("settings-brand"), () => page.getByRole("button", { name: "App Settings & Branding" }).click(), { shotName: s("settings-brand") });
    for (const tab of ["Printing", "Backup", "Updates"]) {
      await probe(page, k(`settings-${tab.toLowerCase()}`), async () => {
        await page.getByRole("button", { name: "App Settings & Branding" }).click();
        await page.waitForTimeout(300);
        await page.getByRole("tab", { name: tab }).click();
      }, { shotName: s(`settings-${tab.toLowerCase()}`) });
    }
    // library
    await go(page, "Library");
    await probe(page, k("lib-add-item"), () => mainBtn("Add item").click(), { shotName: s("lib-add-item") });
    await probe(page, k("lib-create-sticker-menu"), () => mainBtn("Create sticker").click(), { shotName: s("lib-create-sticker-menu") });
    await probe(page, k("lib-custom-sizes"), () => mainBtn("Custom sizes").click(), { shotName: s("lib-custom-sizes") });
    await probe(page, k("lib-scan-qr"), () => mainBtn("Scan QR").click(), { shotName: s("lib-scan-qr") });
    await probe(page, k("lib-export-menu"), () => mainBtn("Export").click(), { shotName: s("lib-export-menu") });
    await probe(page, k("lib-more-menu"), () => mainBtn("More", true).click(), { shotName: s("lib-more-menu") });
    await probe(page, k("lib-columns"), () => mainBtn("Columns").click(), { shotName: s("lib-columns") });
    await probe(page, k("lib-edit-item"), () => page.locator(".app-main").getByRole("button", { name: /^Edit Sony/ }).first().click(), { shotName: s("lib-edit-item") });
    await probe(page, k("lib-sizes"), () => page.locator(".app-main").getByRole("button", { name: "Sizes", exact: true }).first().click(), { shotName: s("lib-sizes") });
    await probe(page, k("lib-serials"), () => page.locator(".app-main").getByRole("button", { name: /serials/ }).first().click(), { shotName: s("lib-serials") });
    await probe(page, k("lib-filters"), () => page.locator(".lib-filter-toggle").click(), { shotName: s("lib-filters") });
    // print
    await go(page, "Print Queue");
    await probe(page, k("print-queue-actions"), () => mainBtn("Queue actions").click(), { shotName: s("print-queue-actions") });
    out[k("print-details")] = await page.evaluate(() => [...document.querySelectorAll(".app-main details > summary")].map((x) => x.innerText.trim().replace(/\s+/g, " ").slice(0, 60)));
    // designer
    await go(page, "Designer");
    await probe(page, k("designer-add-from-library"), () => page.getByRole("button", { name: /Add from Library/ }).click(), { shotName: s("designer-add-from-library") });
    await context.close();
  }

  // Fresh "Verify" entry with an empty queue, and with a queued job
  for (const vp of ["1440x900", "390x844"]) {
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], touch: vp === "390x844" });
    await page.locator(".app-nav").getByRole("button", { name: "Verify", exact: true }).click();
    await page.waitForTimeout(1200);
    const r = {};
    r.emptyQueue = await page.evaluate(() => {
      const n = document.getElementById("scan-check-note");
      const vh = window.innerHeight;
      const q = n?.getBoundingClientRect();
      const sc = document.querySelector(".studio-controls-scroll");
      return { note: n?.innerText || null, noteInView: q ? q.top >= 0 && q.bottom <= vh : null, noteRect: q ? { y: Math.round(q.y), h: Math.round(q.height) } : null, scanCheckExists: Boolean(document.getElementById("scan-check")), scrollTop: Math.round(sc?.scrollTop || 0), active: document.activeElement?.tagName + "." + document.activeElement?.className };
    });
    await shot(page, `verify-${TAG}-${vp}-empty-queue.png`);
    // add test labels then Verify
    const addTest = page.getByRole("button", { name: "Add test labels" });
    await addTest.scrollIntoViewIfNeeded();
    await addTest.click();
    await page.waitForTimeout(800);
    await page.locator(".app-nav").getByRole("button", { name: "Verify", exact: true }).click();
    await page.waitForTimeout(1500);
    r.withQueue = await page.evaluate(() => {
      const d = document.getElementById("scan-check");
      const q = d?.getBoundingClientRect();
      const vh = window.innerHeight;
      return { exists: Boolean(d), open: d?.open, top: q && Math.round(q.top), bottom: q && Math.round(q.bottom), vh, summary: d?.querySelector("summary")?.innerText, active: document.activeElement?.tagName + "#" + document.activeElement?.id, note: document.getElementById("scan-check-note")?.innerText || null, title: document.getElementById("page-title").innerText };
    });
    await shot(page, `verify-${TAG}-${vp}-with-queue.png`);
    out[`${TAG}-${vp}-verify-entry`] = r;
    await context.close();
  }

  fs.writeFileSync(path.join(OUT, `04-dialogs-${TAG}.json`), JSON.stringify(out, null, 1));
  for (const [k, v] of Object.entries(out)) {
    if (v.popups) {
      console.log(k, v.error || "", "| focusOpen:", v.focusOnOpen, "| afterEsc open:", v.openAfterEsc, v.openAfterSecondEsc ?? "", "focus:", v.focusAfterEsc, "| trap:", JSON.stringify(v.trap || null));
      for (const p of v.popups) console.log("    ", p.role, p.cls, `"${(p.name || "").slice(0, 40)}"`, JSON.stringify(p.rect), p.outside ? "OUTSIDE-VIEWPORT" : "", `body ${p.bodyScroll.clientH}/${p.bodyScroll.scrollH}`, `x:${p.innerXScroll.join("|")}`, `close:${p.hasClose} small:${p.smallCount}/${p.controls} unnamed:${p.unnamed} footerInView:${p.footerInView}`, JSON.stringify(p.small.slice(0, 5)));
    } else console.log(k, JSON.stringify(v));
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  fs.writeFileSync(path.join(OUT, `04-dialogs-${TAG}.partial.json`), JSON.stringify(out, null, 1));
  process.exit(1);
});
