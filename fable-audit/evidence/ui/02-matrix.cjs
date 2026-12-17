// Every screen x viewport x theme: screenshot + measured layout values. 40 synthetic items (some long names).
const fs = require("fs");
const path = require("path");
const { launch, open, shot, metrics, makeItems, VIEWPORTS, OUT, MAIN, PR92 } = require("./lib.cjs");

const PAGES = ["Library", "Designer", "Print Queue", "Job history", "Verify", "Import", "Production"];
const URL = process.argv[2] === "pr92" ? PR92 : MAIN;
const TAG = process.argv[2] === "pr92" ? "pr92" : "main";
const ONLY_VP = process.argv[3] ? process.argv[3].split(",") : Object.keys(VIEWPORTS);

async function go(page, name) {
  const inNav = page.locator(".app-nav").getByRole("button", { name, exact: true });
  if (await inNav.isVisible()) {
    await inNav.click();
  } else {
    await page.locator(".app-nav-more").click();
    await page.getByRole("dialog").getByRole("button", { name }).click();
  }
  await page.waitForTimeout(700);
}

async function measure(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const vis = (el) => {
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      return cs.display !== "none" && cs.visibility !== "hidden" && b.width > 0 && b.height > 0;
    };
    const name = (el) => (el.getAttribute("aria-label") || el.innerText || el.getAttribute("title") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 50);
    const cls = (el) => (typeof el.className === "string" ? el.className : el.className?.baseVal || "").slice(0, 60);
    const scrollers = [];
    for (const el of document.querySelectorAll(".app *")) {
      if (!vis(el)) continue;
      const cs = getComputedStyle(el);
      const sx = el.scrollWidth - el.clientWidth;
      const sy = el.scrollHeight - el.clientHeight;
      const canX = /(auto|scroll)/.test(cs.overflowX) && sx > 1;
      const canY = /(auto|scroll)/.test(cs.overflowY) && sy > 1;
      if (canX || canY) scrollers.push({ el: `${el.tagName.toLowerCase()}.${cls(el)}`, clientW: el.clientWidth, scrollW: el.scrollWidth, clientH: el.clientHeight, scrollH: el.scrollHeight, x: canX, y: canY });
    }
    // text clipped by ellipsis / hidden overflow
    const clipped = [];
    for (const el of document.querySelectorAll(".app *")) {
      if (!vis(el) || el.children.length > 0) continue;
      const cs = getComputedStyle(el);
      if (el.tagName === "INPUT" || el.tagName === "SELECT") {
        if (el.tagName === "INPUT" && el.type === "text" && el.scrollWidth - el.clientWidth > 2) clipped.push({ el: `input.${cls(el)}`, text: (el.value || el.placeholder).slice(0, 50), clientW: el.clientWidth, scrollW: el.scrollWidth });
        continue;
      }
      if (/(hidden|clip)/.test(cs.overflowX) && el.scrollWidth - el.clientWidth > 2 && el.innerText.trim()) clipped.push({ el: `${el.tagName.toLowerCase()}.${cls(el)}`, text: el.innerText.trim().slice(0, 50), clientW: el.clientWidth, scrollW: el.scrollWidth });
    }
    // interactive targets
    const small = [];
    let interactive = 0;
    for (const el of document.querySelectorAll('.app button, .app a[href], .app select, .app input, .app summary, .app [role=tab], .app [role=button]')) {
      if (!vis(el)) continue;
      if (el.classList.contains("sr-only")) continue;
      if (el.tagName === "INPUT" && el.type === "file") continue;
      const b = el.getBoundingClientRect();
      if (b.bottom < 0 || b.top > vh || b.right < 0 || b.left > vw) continue; // only on-screen ones
      interactive += 1;
      let w = b.width;
      let h = b.height;
      // a checkbox/radio inside a label takes the label's box as its target
      if (el.tagName === "INPUT" && (el.type === "checkbox" || el.type === "radio")) {
        const lab = el.closest("label");
        if (lab) {
          const lb = lab.getBoundingClientRect();
          w = lb.width;
          h = lb.height;
        }
      }
      if (Math.min(w, h) < 44) small.push({ el: `${el.tagName.toLowerCase()}.${cls(el)}`, name: name(el), w: Math.round(w), h: Math.round(h) });
    }
    const primaries = [...document.querySelectorAll(".app-main .ui-btn--primary, .app-main [class*=primary]")]
      .filter((el) => vis(el) && el.tagName === "BUTTON")
      .map((el) => {
        const b = el.getBoundingClientRect();
        return { name: name(el), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), inView: b.top >= 0 && b.bottom <= vh && b.left >= 0 && b.right <= vw, disabled: el.disabled };
      });
    const sticky = [...document.querySelectorAll(".app *")].filter((el) => vis(el) && getComputedStyle(el).position === "sticky").map((el) => `${el.tagName.toLowerCase()}.${cls(el)}`);
    return { scrollers, clipped: clipped.slice(0, 40), clippedCount: clipped.length, small: small.slice(0, 60), smallCount: small.length, interactive, primaries, sticky: [...new Set(sticky)].slice(0, 20) };
  });
}

(async () => {
  const browser = await launch();
  const all = {};
  for (const vpName of ONLY_VP) {
    const vp = VIEWPORTS[vpName];
    for (const theme of ["light", "dark"]) {
      const touch = vp.width < 1024;
      const { context, page, errors } = await open(browser, { url: URL, viewport: vp, theme, touch, storage: { babin_sticker_items: makeItems(40, { long: true }) } });
      for (const name of PAGES) {
        const slug = name.toLowerCase().replace(/\s+/g, "-");
        const key = `${TAG}-${vpName}-${theme}-${slug}`;
        try {
          await go(page, name);
          if (name === "Designer") {
            // open the first library item in the designer if nothing is selected
          }
          await shot(page, `mx-${key}.png`);
          all[key] = { metrics: await metrics(page), ...(await measure(page)) };
        } catch (e) {
          all[key] = { error: String(e).slice(0, 300) };
          // close any dialog left open
          await page.keyboard.press("Escape").catch(() => {});
        }
      }
      all[`${TAG}-${vpName}-${theme}-errors`] = errors;
      await context.close();
    }
  }
  fs.writeFileSync(path.join(OUT, `02-matrix-${TAG}${process.argv[3] ? "-" + process.argv[3].replace(/,/g, "_") : ""}.json`), JSON.stringify(all, null, 1));
  // compact console summary
  for (const [k, v] of Object.entries(all)) {
    if (!v.metrics) {
      console.log(k, JSON.stringify(v).slice(0, 200));
      continue;
    }
    const m = v.metrics;
    console.log(
      k,
      `nav=${m.app.nav} docX=${m.doc.scrollW - m.doc.clientW} appX=${m.app.scrollW - m.app.clientW} appY=${m.app.scrollH - m.app.clientH} mainX=${m.main.scrollW - m.main.clientW} mainY=${m.main.scrollH - m.main.clientH}`,
      `clipped=${v.clippedCount} small=${v.smallCount}/${v.interactive}`,
      "| scroll:",
      v.scrollers.map((s) => `${s.el.split(" ")[0]}${s.x ? ` X${s.clientW}/${s.scrollW}` : ""}${s.y ? ` Y${s.clientH}/${s.scrollH}` : ""}`).join("; "),
      "| primary:",
      v.primaries.map((p) => `${p.name}@${p.x},${p.y}${p.inView ? "" : " OFFSCREEN"}${p.disabled ? " dis" : ""}`).join("; ")
    );
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
