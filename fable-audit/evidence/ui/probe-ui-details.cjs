const fs = require("fs");
const path = require("path");
const libPath = path.join(__dirname, "lib.js");
const libMod = { exports: {} };
new Function("require", "module", "exports", "__dirname", "__filename", fs.readFileSync(libPath, "utf8"))(
  require,
  libMod,
  libMod.exports,
  __dirname,
  libPath
);
const lib = libMod.exports;
const SEED_STORAGE = { babin_sticker_items: JSON.stringify(lib.makeItems(18, { long: true })) };

async function measureContrast(page, selectors) {
  return page.evaluate((sels) => {
    const parse = (s) => {
      if (!s) return null;
      const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
      return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
    };
    const blend = (fg, bg) => ({
      r: Math.round(fg.r * fg.a + bg.r * (1 - fg.a)),
      g: Math.round(fg.g * fg.a + bg.g * (1 - fg.a)),
      b: Math.round(fg.b * fg.a + bg.b * (1 - fg.a)),
      a: 1,
    });
    const effBg = (el) => {
      const st = [];
      let c = el;
      while (c && c.nodeType === 1) {
        const col = parse(getComputedStyle(c).backgroundColor);
        if (col && col.a > 0) st.push(col);
        c = c.parentElement;
      }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = st.length - 1; i >= 0; i -= 1) bg = blend(st[i], bg);
      return bg;
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a, b) => {
      const l1 = lum(a), l2 = lum(b);
      return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
    };
    const out = [];
    for (const [key, sel] of sels) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const bg = effBg(el);
      const fg = blend(parse(cs.color) || { r: 0, g: 0, b: 0, a: 1 }, bg);
      const rat = ratio(fg, bg);
      out.push({ key, text: (el.innerText || "").trim().slice(0, 30), fg: `rgb(${fg.r},${fg.g},${fg.b})`, bg: `rgb(${bg.r},${bg.g},${bg.b})`, fontSize: cs.fontSize, ratio: rat, passAA: rat >= 4.5 });
    }
    return out;
  }, selectors);
}

const CONTRAST_SELS = [
  ["btn-primary", ".ui-btn-primary:not(:disabled)"],
  ["btn-secondary", ".ui-btn-secondary:not(:disabled)"],
  ["btn-ghost", ".ui-btn-ghost:not(:disabled)"],
  ["btn-disabled", ".ui-btn:disabled"],
  ["status-gray", ".ui-status"],
  ["status-green", ".ui-status--green"],
  ["status-blue", ".ui-status--blue"],
  ["status-amber", ".ui-status--amber"],
  ["status-orange", ".ui-status--orange"],
  ["status-red", ".ui-status--red"],
  ["lib-red-chip", ".lib-size-pill--active, button[style*='199'], .lib-size[aria-pressed='true']"],
  ["disclosure-link", ".dsg-disclosure > summary"],
  ["ui-link", ".ui-link"],
  ["nav-active", ".app-nav-item[aria-current='page']"],
  ["nav-inactive", ".app-nav-item:not([aria-current='page'])"],
];

async function main() {
  const browser = await lib.launch();
  const res = {};
  try {
    // 1. Production 700x800 CSS breakpoint clash check (641-767px)
    {
      const { context, page } = await lib.open(browser, { viewport: { width: 700, height: 800 }, url: lib.MAIN, storage: SEED_STORAGE });
      await page.locator("nav[aria-label='Main navigation']").getByRole("button", { name: "More", exact: true }).click();
      await page.locator(".app-more-list").getByRole("button", { name: "Production", exact: true }).click();
      await page.waitForTimeout(300);
      res.prod700 = await page.evaluate(() => {
        const sp = document.querySelector(".studio-production");
        const nav = document.querySelector(".studio-production-nav");
        const cnt = document.querySelector(".studio-production-content");
        const cs = getComputedStyle(sp);
        const nr = nav.getBoundingClientRect();
        const cr = cnt.getBoundingClientRect();
        return {
          appNav: document.querySelector(".app").dataset.nav,
          gridCols: cs.gridTemplateColumns,
          gridAreas: cs.gridTemplateAreas,
          navRect: { x: Math.round(nr.x), y: Math.round(nr.y), w: Math.round(nr.width), h: Math.round(nr.height) },
          contentRect: { x: Math.round(cr.x), y: Math.round(cr.y), w: Math.round(cr.width), h: Math.round(cr.height) },
        };
      });
      await lib.shot(page, "main-700x800-production-light.png");
      await context.close();
    }

    // 2. Real contrast measurements on Library, Designer, Production (light & dark) + red size chip + disabled buttons
    for (const theme of ["light", "dark"]) {
      const { context, page } = await lib.open(browser, { viewport: lib.VIEWPORTS["1440x900"], url: lib.MAIN, storage: SEED_STORAGE, theme });
      // Add 1 item to queue so In queue blue chip shows
      await page.keyboard.press("Control+/");
      await page.fill("#quick-search-input", "SYN-LEN-001");
      await page.waitForTimeout(150);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(200);
      const libC = await measureContrast(page, CONTRAST_SELS);
      // Specifically measure red active size button in Library
      const redBtn = await page.evaluate(() => {
        const btns = [...document.querySelectorAll("button")].filter((b) => /51×25.*★|70×30.*★/.test(b.innerText));
        if (!btns[0]) return null;
        const cs = getComputedStyle(btns[0]);
        return { text: btns[0].innerText.trim(), color: cs.color, bg: cs.backgroundColor, cls: btns[0].className };
      });
      await page.locator("nav").getByRole("button", { name: "Production" }).click();
      await page.waitForTimeout(300);
      const prodC = await measureContrast(page, CONTRAST_SELS);
      await page.locator(".prod-tool", { hasText: "Layout draft" }).click();
      await page.waitForTimeout(250);
      const layC = await measureContrast(page, CONTRAST_SELS);
      res[`contrast_${theme}`] = { lib: libC, redBtn, prod: prodC, layout: layC };
      await context.close();
    }

    // 3. Designer 768x1024 button text overflow measurement
    {
      const { context, page } = await lib.open(browser, { viewport: { width: 768, height: 1024 }, url: lib.MAIN, storage: SEED_STORAGE });
      await page.locator("nav").getByRole("button", { name: "Designer" }).click();
      await page.waitForTimeout(300);
      res.designer768 = await page.evaluate(() => {
        const sel = document.querySelector(".dsg-selection");
        const btns = [...(sel?.querySelectorAll("button") || [])].map((b) => {
          const cs = getComputedStyle(b);
          return { text: b.innerText.trim(), w: Math.round(b.getBoundingClientRect().width), scrollW: b.scrollWidth, clientW: b.clientWidth, overflow: b.scrollWidth > b.clientWidth + 1, whiteSpace: cs.whiteSpace };
        });
        return { panelW: Math.round(sel?.getBoundingClientRect().width || 0), btns };
      });
      await context.close();
    }

    // 4. PR #92 vs main fresh load WITHOUT page.reload() — verify lazy chunk requests
    for (const [label, url] of [["main", lib.MAIN], ["pr92", lib.PR92]]) {
      const ctx = await browser.newContext({ viewport: lib.VIEWPORTS["1440x900"] });
      const page = await ctx.newPage();
      const failed = [];
      const errs = [];
      const httpErr = [];
      page.on("requestfailed", (r) => failed.push({ url: r.url(), reason: r.failure()?.errorText }));
      page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
      page.on("pageerror", (e) => errs.push("pageerror:" + e.message));
      page.on("response", (r) => { if (r.status() >= 400) httpErr.push({ url: r.url(), status: r.status() }); });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.waitForSelector(".app");
      for (const name of ["Designer", "Print Queue", "Import", "Production"]) {
        await page.locator("nav").getByRole("button", { name, exact: true }).click();
        await page.waitForTimeout(300);
      }
      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      await page.waitForSelector("[role='dialog']");
      await page.waitForTimeout(200);
      await page.keyboard.press("Escape");
      res[`freshLoad_${label}`] = { failed, errs, httpErr };
      await ctx.close();
    }

    // 5. Focus restoration check (clicking Quick Scan vs Ctrl+/, Add item, Scan QR, More sheet) + scoped modal touch targets
    {
      const { context, page } = await lib.open(browser, { viewport: lib.VIEWPORTS["1440x900"], url: lib.MAIN, storage: SEED_STORAGE });
      await page.getByRole("button", { name: "Quick Scan" }).click();
      await page.waitForSelector("#quick-search-input");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
      const afterQuickScanClick = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") || document.activeElement?.tagName);

      await page.getByRole("button", { name: "Add item" }).first().click();
      await page.waitForSelector("[role='dialog']");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
      const afterAddItemEsc = await page.evaluate(() => document.activeElement?.innerText?.trim() || document.activeElement?.tagName);

      await page.locator("[data-testid='library-scan-qr']").click();
      await page.waitForSelector("[role='dialog']");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
      const afterQrScanEsc = await page.evaluate(() => document.activeElement?.innerText?.trim() || document.activeElement?.tagName);

      // Library search placeholder & columns
      const libInfo = await page.evaluate(() => {
        const inp = document.querySelector(".lib-dock input[type='search'], .lib-dock input");
        const ths = [...document.querySelectorAll(".ui-table th")].map((th) => th.innerText.trim());
        return {
          searchPlaceholder: inp?.placeholder,
          searchClientW: inp?.clientWidth,
          headers: ths,
        };
      });

      // Scoped Settings targets inside [role='dialog']
      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      await page.waitForSelector("[role='dialog']");
      const settingsSmallTargets = {};
      for (const tab of ["Brand", "Printing", "Backup", "Updates"]) {
        await page.locator("[role='dialog'] [role='tab']", { hasText: tab }).click();
        await page.waitForTimeout(150);
        settingsSmallTargets[tab] = await page.evaluate(() => {
          const dlg = document.querySelector("[role='dialog']");
          const out = [];
          for (const el of dlg.querySelectorAll("button, input:not([hidden]):not([type='hidden']), select, textarea, [role='tab'], [role='radio'], summary")) {
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || el.closest("[hidden]")) continue;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            if (el.tagName === "INPUT" && (el.type === "checkbox" || el.type === "radio")) {
              const lr = el.closest("label")?.getBoundingClientRect();
              if (lr && lr.width >= 44 && lr.height >= 44) continue;
            }
            if (r.width < 44 || r.height < 44) out.push({ tag: el.tagName.toLowerCase(), text: (el.getAttribute("aria-label") || el.innerText || "").trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) });
          }
          return out;
        });
      }
      await page.keyboard.press("Escape");

      res.misc = { afterQuickScanClick, afterAddItemEsc, afterQrScanEsc, libInfo, settingsSmallTargets };
      await context.close();
    }

    // 6. Check More sheet Escape focus restore on phone 390x844
    {
      const { context, page } = await lib.open(browser, { viewport: { width: 390, height: 844 }, url: lib.MAIN, storage: SEED_STORAGE, mobile: true, touch: true });
      await page.locator("nav").getByRole("button", { name: "More", exact: true }).click();
      await page.waitForSelector(".app-more-list");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
      res.moreSheetFocusRestore = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") || document.activeElement?.tagName);

      // Check More icon alignment vs Library icon
      res.barIconAlignment = await page.evaluate(() => {
        return [...document.querySelectorAll(".app-nav-item, .app-nav-more")]
          .filter((el) => getComputedStyle(el).display !== "none")
          .map((el) => {
            const br = el.getBoundingClientRect();
            const svg = el.querySelector("svg")?.getBoundingClientRect();
            const lbl = el.querySelector(".app-nav-label")?.getBoundingClientRect();
            return {
              label: el.innerText.trim(),
              btn: { x: Math.round(br.x), y: Math.round(br.y), w: Math.round(br.width), h: Math.round(br.height) },
              svgCenterOffsetX: svg ? Math.round((svg.left + svg.right) / 2 - (br.left + br.right) / 2) : null,
              svgTopOffset: svg ? Math.round(svg.top - br.top) : null,
              lblTopOffset: lbl ? Math.round(lbl.top - br.top) : null,
              alignItems: getComputedStyle(el).alignItems,
            };
          });
      });
      await context.close();
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(lib.OUT, "probe-ui-details.json"), JSON.stringify(res, null, 2));
  console.log(JSON.stringify(res, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
