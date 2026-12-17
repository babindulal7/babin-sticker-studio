// Accessibility: contrast from computed styles, keyboard walk, names, target sizes, reduced motion, colour-only status.
const fs = require("fs");
const path = require("path");
const { launch, open, shot, VIEWPORTS, OUT, MAIN, PR92 } = require("./lib.cjs");
const URL = process.argv[2] === "pr92" ? PR92 : MAIN;
const TAG = process.argv[2] === "pr92" ? "pr92" : "main";
const out = {};
const save = () => fs.writeFileSync(path.join(OUT, `06-a11y-${TAG}.json`), JSON.stringify(out, null, 1));
const PAGES = ["Library", "Designer", "Print Queue", "Import", "Production"];

async function go(page, name) {
  const inNav = page.locator(".app-nav").getByRole("button", { name, exact: true });
  if (await inNav.isVisible()) await inNav.click();
  else {
    await page.locator(".app-nav-more").click();
    await page.getByRole("dialog").getByRole("button", { name }).click();
  }
  await page.waitForTimeout(600);
}

// runs in the page: contrast of every visible text node against its effective background
function contrastScan() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] };
    }
    const s = c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/);
    if (s) return { r: +s[1] * 255, g: +s[2] * 255, b: +s[3] * 255, a: s[4] === undefined ? 1 : +s[4] };
    return null;
  };
  const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const bgOf = (el) => {
    const layers = [];
    let n = el;
    let img = false;
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== "none" && !/radial-gradient/.test(cs.backgroundImage)) img = true;
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
      n = n.parentElement;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i -= 1) base = over(layers[i], base);
    return { c: base, img };
  };
  const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const res = new Map();
  const walker = document.createTreeWalker(document.querySelector(".app"), NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const text = node.nodeValue.trim();
    if (!text) continue;
    const el = node.parentElement;
    if (!el || el.closest("svg") || el.closest(".studio-preview-scroll svg")) continue;
    const cs = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    if (cs.display === "none" || cs.visibility === "hidden" || b.width === 0 || +cs.opacity === 0) continue;
    if (el.closest(".sr-only")) continue;
    const fg0 = parse(cs.color);
    if (!fg0) continue;
    const bg = bgOf(el);
    // element opacity chain
    let op = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const fg = over({ ...fg0, a: fg0.a * op }, bg.c);
    const size = parseFloat(cs.fontSize);
    const bold = +cs.fontWeight >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    const r = ratio(fg, bg.c);
    const need = large ? 3 : 4.5;
    const disabled = Boolean(el.closest(":disabled,[aria-disabled=true]"));
    const key = `${hex(fg)} on ${hex(bg.c)} ${size}px/${cs.fontWeight}${disabled ? " (disabled)" : ""}`;
    const cur = res.get(key) || { key, ratio: +r.toFixed(2), need, fail: r < need, disabled, img: bg.img, n: 0, samples: [], cls: new Set() };
    cur.n += 1;
    if (cur.samples.length < 3) cur.samples.push(text.slice(0, 32));
    cur.cls.add(`${el.tagName.toLowerCase()}.${typeof el.className === "string" ? el.className.split(" ")[0] : ""}`);
    res.set(key, cur);
  }
  // placeholder and border contrast for inputs
  const inputs = [...document.querySelectorAll(".app input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]), .app select, .app textarea")].filter((i) => i.getBoundingClientRect().width > 0).slice(0, 1);
  const extra = inputs.map((i) => { const cs = getComputedStyle(i); const bg = bgOf(i.parentElement).c; const bc = parse(cs.borderTopColor); const ph = parse(getComputedStyle(i, "::placeholder").color); const ibg = bgOf(i).c; return { border: bc ? `${hex(bc)} vs ${hex(bg)} = ${ratio(over(bc, bg), bg).toFixed(2)}` : null, placeholder: ph ? `${hex(over(ph, ibg))} on ${hex(ibg)} = ${ratio(over(ph, ibg), ibg).toFixed(2)}` : null }; });
  return { rows: [...res.values()].map((v) => ({ ...v, cls: [...v.cls].slice(0, 4) })).sort((a, b) => a.ratio - b.ratio), extra };
}

(async () => {
  const browser = await launch();

  // ---- contrast, both themes, desktop
  for (const theme of ["light", "dark"]) {
    const { context, page } = await open(browser, { url: URL, theme });
    for (const name of PAGES) {
      await go(page, name);
      if (name === "Print Queue") {
        const add = page.getByRole("button", { name: "Add test labels" });
        if (await add.count()) { await add.scrollIntoViewIfNeeded(); await add.click(); await page.waitForTimeout(700); }
      }
      const scan = await page.evaluate(contrastScan);
      out[`contrast-${theme}-${name}`] = { total: scan.rows.length, fails: scan.rows.filter((r) => r.fail), lowestPassing: scan.rows.filter((r) => !r.fail).slice(0, 4), extra: scan.extra };
    }
    // dialogs
    await page.getByRole("button", { name: "App Settings & Branding" }).click();
    await page.waitForTimeout(400);
    for (const tab of ["Brand", "Printing", "Backup", "Updates"]) {
      await page.getByRole("tab", { name: tab }).click();
      await page.waitForTimeout(300);
      const scan = await page.evaluate(contrastScan);
      out[`contrast-${theme}-Settings-${tab}`] = { total: scan.rows.length, fails: scan.rows.filter((r) => r.fail) };
    }
    await page.keyboard.press("Escape");
    // token values as resolved
    out[`tokens-${theme}`] = await page.evaluate(() => { const cs = getComputedStyle(document.documentElement); const o = {}; for (const k of ["canvas", "surface", "surface-2", "surface-3", "text", "text-2", "disabled", "border", "input-line", "link", "red", "st-red-fg", "st-green-fg", "st-amber-fg", "st-orange-fg", "tint-gray", "preview-bg"]) o[k] = cs.getPropertyValue("--" + k).trim(); return o; });
    save();
    await context.close();
  }

  // ---- keyboard walk per page (desktop 1440, 3 sample items)
  {
    const { context, page } = await open(browser, { url: URL });
    for (const name of PAGES) {
      await go(page, name);
      // start from the top of the document
      await page.evaluate(() => { document.activeElement?.blur(); window.getSelection()?.removeAllRanges(); });
      await page.locator(".skip-link").focus();
      const seq = [];
      let noRing = [];
      let offscreen = 0;
      let firstMain = -1;
      let primaryAt = -1;
      const primaryRe = { Library: /^Add item$/, Designer: /Add \d+ to Print Queue/, "Print Queue": /^Print \d+ Sticker/, Import: /^Choose file$/, Production: /Open print queue/ }[name];
      for (let i = 1; i <= 160; i += 1) {
        await page.keyboard.press("Tab");
        const r = await page.evaluate(() => {
          const a = document.activeElement;
          if (!a || a === document.body) return { body: true };
          const cs = getComputedStyle(a);
          const b = a.getBoundingClientRect();
          // a wrapper may draw the ring (:focus-within)
          let ring = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
          let p = a.parentElement;
          for (let d = 0; d < 3 && p && !ring; d += 1, p = p.parentElement) { const pc = getComputedStyle(p); if (pc.outlineStyle !== "none" && parseFloat(pc.outlineWidth) > 0) ring = true; }
          return { label: `${a.tagName.toLowerCase()}${a.getAttribute("role") ? "[" + a.getAttribute("role") + "]" : ""} "${(a.getAttribute("aria-label") || a.innerText || a.getAttribute("placeholder") || a.title || a.name || "").trim().replace(/\s+/g, " ").slice(0, 36)}"`, ring, inMain: Boolean(a.closest(".app-main")), onScreen: b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth, text: (a.innerText || "").trim() };
        });
        if (r.body) { seq.push("(body)"); break; }
        seq.push(r.label);
        if (!r.ring) noRing.push(r.label);
        if (!r.onScreen) offscreen += 1;
        if (r.inMain && firstMain < 0) firstMain = i;
        if (primaryAt < 0 && primaryRe.test(r.text)) primaryAt = i;
        if (i > 20 && seq[0] === r.label) break; // wrapped
      }
      out[`kbd-${name}`] = { tabStopsWalked: seq.length, firstMainStop: firstMain, primaryActionAtStop: primaryAt, noRing: [...new Set(noRing)].slice(0, 15), offscreenAfterFocus: offscreen, first30: seq.slice(0, 30) };
      if (name === "Library") {
        // focus ring picture on a nav item and a row control
        await page.locator(".app-nav-item").nth(1).focus();
        await page.keyboard.press("Tab");
        await shot(page, `a11y-${TAG}-focus-ring-nav.png`, { clip: { x: 0, y: 60, width: 520, height: 320 } });
      }
    }
    // per-row tab stops in the library table
    await go(page, "Library");
    out["kbd-library-row"] = await page.evaluate(() => { const tr = document.querySelector(".lib-table tbody tr"); const f = [...tr.querySelectorAll("button,input,select,a[href],[tabindex]")].filter((e) => e.tabIndex >= 0 && e.getBoundingClientRect().width > 0); return { tabStopsPerRow: f.length, names: f.map((e) => (e.getAttribute("aria-label") || e.innerText || "").trim().slice(0, 30)) }; });
    save();
    await context.close();
  }

  // ---- names, images, landmarks, headings, targets (<24 desktop, <44 touch), colour-only status
  for (const vp of ["1440x900", "390x844"]) {
    const touch = vp === "390x844";
    const { context, page } = await open(browser, { url: URL, viewport: VIEWPORTS[vp], touch });
    for (const name of PAGES) {
      await go(page, name);
      if (name === "Print Queue") {
        const add = page.getByRole("button", { name: "Add test labels" });
        if (await add.count()) { await add.scrollIntoViewIfNeeded(); await add.click(); await page.waitForTimeout(700); }
      }
      out[`names-${vp}-${name}`] = await page.evaluate((limit) => {
        const vis = (e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== "hidden"; };
        const nameOf = (e) => (e.getAttribute("aria-label") || (e.getAttribute("aria-labelledby") && document.getElementById(e.getAttribute("aria-labelledby").split(" ")[0])?.innerText) || e.innerText || e.title || "").trim();
        const ctrls = [...document.querySelectorAll(".app button, .app a[href], .app select, .app input:not([type=hidden]), .app textarea, .app summary, .app [role=button], .app [role=tab]")].filter(vis).filter((e) => !(e.tagName === "INPUT" && e.type === "file"));
        const unnamed = ctrls.filter((e) => {
          if (e.tagName === "INPUT" || e.tagName === "SELECT" || e.tagName === "TEXTAREA") {
            const lab = e.labels && e.labels.length ? e.labels[0].innerText.trim() : "";
            return !(e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || lab || e.title);
          }
          return !nameOf(e);
        }).map((e) => `${e.tagName.toLowerCase()}[${e.type || ""}].${typeof e.className === "string" ? e.className.slice(0, 40) : ""} near "${(e.closest("label,div,td")?.innerText || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`);
        const placeholderOnly = ctrls.filter((e) => (e.tagName === "INPUT" || e.tagName === "TEXTAREA") && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby") && !(e.labels && e.labels.length) && e.placeholder).length;
        const iconOnly = ctrls.filter((e) => e.tagName === "BUTTON" && !e.innerText.trim()).map((e) => ({ name: e.getAttribute("aria-label") || null, title: e.title || null }));
        const small = ctrls.map((e) => { let b = e.getBoundingClientRect(); if (e.tagName === "INPUT" && (e.type === "checkbox" || e.type === "radio")) { const l = e.closest("label, .lib-hit, .ui-check"); if (l) b = l.getBoundingClientRect(); } return { n: nameOf(e).replace(/\s+/g, " ").slice(0, 30) || e.tagName, w: Math.round(b.width), h: Math.round(b.height), cls: typeof e.className === "string" ? e.className.slice(0, 30) : "" }; }).filter((b) => Math.min(b.w, b.h) < limit);
        const imgs = [...document.querySelectorAll(".app img")].filter(vis).map((i) => ({ alt: i.getAttribute("alt"), src: i.src.slice(0, 40) }));
        const statuses = [...document.querySelectorAll(".app .ui-status")].filter(vis).slice(0, 30).map((s) => ({ t: s.innerText.trim(), icon: Boolean(s.querySelector("svg")) }));
        const landmarks = { nav: document.querySelectorAll("nav").length, main: document.querySelectorAll("main").length, aside: [...document.querySelectorAll("aside")].filter(vis).map((a) => a.getAttribute("aria-label")), header: document.querySelectorAll("header").length, h1: [...document.querySelectorAll("h1")].filter(vis).map((h) => h.innerText) };
        const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5")].filter(vis).map((h) => +h.tagName[1]);
        const skips = headings.filter((lvl, i) => i > 0 && lvl - headings[i - 1] > 1).length;
        const tables = [...document.querySelectorAll(".app table")].filter(vis).map((t) => ({ caption: t.caption?.innerText || t.getAttribute("aria-label") || null, thScope: [...t.querySelectorAll("th")].filter((th) => th.getAttribute("scope")).length, th: t.querySelectorAll("th").length, sortAttr: [...t.querySelectorAll("th[aria-sort]")].length }));
        return { controls: ctrls.length, unnamed, placeholderOnly, iconOnlyCount: iconOnly.length, iconOnlyWithoutName: iconOnly.filter((i) => !i.name).length, small: small.slice(0, 25), smallCount: small.length, imgs, statuses: statuses.slice(0, 12), statusWithoutIcon: statuses.filter((s) => !s.icon).length, landmarks, headingSkips: skips, tables, lang: document.documentElement.lang, title: document.title };
      }, touch ? 44 : 24);
    }
    save();
    await context.close();
  }

  // ---- colour-only: the suggested-size chip and queued/print states in the library row
  {
    const { context, page } = await open(browser, { url: URL, dsf: 2 });
    out.colourOnly = await page.evaluate(() => {
      const row = document.querySelector(".lib-table tbody tr");
      const chips = [...row.querySelectorAll(".lib-chips button")].map((b) => { const cs = getComputedStyle(b); return { t: b.innerText.trim(), label: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed"), bg: cs.backgroundColor, color: cs.color, hasGlyph: /★|✓/.test(b.innerText) || b.querySelectorAll("svg").length, title: b.title }; });
      return { chips };
    });
    await shot(page, `a11y-${TAG}-size-chips.png`, { clip: { x: 960, y: 190, width: 480, height: 280 } });
    save();
    await context.close();
  }

  // ---- reduced motion
  {
    const probe = async (reducedMotion) => {
      const { context, page } = await open(browser, { url: URL, reducedMotion });
      const base = await page.evaluate(() => { const n = document.querySelector(".app-nav-item"); const cs = getComputedStyle(n); return { navTransition: cs.transitionDuration, matches: matchMedia("(prefers-reduced-motion: reduce)").matches }; });
      await page.locator(".app-quickscan").click();
      await page.waitForTimeout(50);
      const dlg = await page.evaluate(() => { const d = document.querySelector('[aria-modal="true"]'); const o = d.parentElement; return { dialogAnim: getComputedStyle(d).animationName + " " + getComputedStyle(d).animationDuration, overlayAnim: getComputedStyle(o).animationName + " " + getComputedStyle(o).animationDuration }; });
      await page.keyboard.press("Escape");
      // inline transitions / smooth scrolling that the global rule cannot reach
      const inline = await page.evaluate(() => [...document.querySelectorAll("[style*=transition],[style*=animation]")].length);
      await context.close();
      return { ...base, ...dlg, inlineAnimatedNodes: inline };
    };
    out.reducedMotion = { noPreference: await probe("no-preference"), reduce: await probe("reduce") };
    save();
  }

  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => {
  console.error(e);
  save();
  process.exit(1);
});
