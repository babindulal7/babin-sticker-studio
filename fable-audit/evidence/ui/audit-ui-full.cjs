// Comprehensive Domain Audit A (UI/UX, Navigation, Layout) script.
// Read-only against served builds at 127.0.0.1:4400 (main f621d49) and 127.0.0.1:4401 (PR #92 d60d2e2).
// Synthetic data only; writes screenshots & JSON report strictly into evidence/ui/.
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

const ALL_VIEWPORTS = [
  { name: "320x568", width: 320, height: 568, mobile: true, touch: true },
  { name: "390x844", width: 390, height: 844, mobile: true, touch: true },
  { name: "768x1024", width: 768, height: 1024, mobile: false, touch: true },
  { name: "820x1180", width: 820, height: 1180, mobile: false, touch: true },
  { name: "1024x768", width: 1024, height: 768, mobile: false, touch: false },
  { name: "1280x800", width: 1280, height: 800, mobile: false, touch: false },
  { name: "1440x900", width: 1440, height: 900, mobile: false, touch: false },
  { name: "1920x1080", width: 1920, height: 1080, mobile: false, touch: false },
];

const SEED_ITEMS = lib.makeItems(18, { long: true });
const SEED_STORAGE = {
  babin_sticker_items: JSON.stringify(SEED_ITEMS),
};

function attachNetAndErrors(page, bucket) {
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") {
      bucket.console.push({ type: m.type(), text: m.text() });
    }
  });
  page.on("pageerror", (e) => {
    bucket.pageerrors.push(e.message);
  });
  page.on("requestfailed", (req) => {
    bucket.requestfailed.push({ url: req.url(), reason: req.failure()?.errorText || "unknown" });
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      bucket.httpErrors.push({ url: res.url(), status: res.status() });
    }
  });
}

async function navClick(page, label) {
  const nav = page.locator("nav[aria-label='Main navigation']");
  const btn = nav.getByRole("button", { name: label, exact: true });
  if (await btn.isVisible()) {
    await btn.click();
    await page.waitForTimeout(250);
    return "nav";
  }
  const more = nav.getByRole("button", { name: "More", exact: true });
  if (await more.isVisible()) {
    await more.click();
    await page.waitForSelector(".app-more-list", { timeout: 5000 });
    await page.locator(".app-more-list").getByRole("button", { name: label, exact: true }).click();
    await page.waitForTimeout(250);
    return "more";
  }
  return "hidden";
}

async function collectContrast(page) {
  return page.evaluate(() => {
    const parseColor = (s) => {
      if (!s) return null;
      const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    };
    const blend = (fg, bg) => {
      const a = fg.a;
      return {
        r: Math.round(fg.r * a + bg.r * (1 - a)),
        g: Math.round(fg.g * a + bg.g * (1 - a)),
        b: Math.round(fg.b * a + bg.b * (1 - a)),
        a: 1,
      };
    };
    const effectiveBg = (el) => {
      const stack = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseColor(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0) stack.push(c);
        cur = cur.parentElement;
      }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        bg = blend(stack[i], bg);
      }
      return bg;
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (c1, c2) => {
      const l1 = lum(c1);
      const l2 = lum(c2);
      const hi = Math.max(l1, l2);
      const lo = Math.min(l1, l2);
      return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
    };
    const rgbStr = (c) => `rgb(${c.r},${c.g},${c.b})`;

    const selectors = [
      { key: "title", sel: "#page-title" },
      { key: "subtitle", sel: ".app-subtitle" },
      { key: "nav-active", sel: ".app-nav-item[aria-current='page']" },
      { key: "nav-inactive", sel: ".app-nav-item:not([aria-current='page'])" },
      { key: "nav-count-brand", sel: ".app-nav-count[data-tone='brand']" },
      { key: "nav-count-default", sel: ".app-nav-count:not([data-tone='brand'])" },
      { key: "quickscan-btn", sel: ".app-quickscan" },
      { key: "quickscan-kbd", sel: ".app-quickscan .ui-kbd" },
      { key: "btn-primary", sel: ".ui-btn--primary" },
      { key: "btn-secondary", sel: ".ui-btn--secondary" },
      { key: "btn-ghost", sel: ".ui-btn--ghost" },
      { key: "status-chip-gray", sel: ".ui-chip--gray" },
      { key: "status-chip-green", sel: ".ui-chip--green" },
      { key: "status-chip-blue", sel: ".ui-chip--blue" },
      { key: "status-chip-amber", sel: ".ui-chip--amber" },
      { key: "status-chip-red", sel: ".ui-chip--red" },
      { key: "lib-sku", sel: ".lib-sku" },
      { key: "lib-muted", sel: ".ui-help, .prod-note, .app-subtitle" },
      { key: "input-text", sel: "input.ui-input" },
      { key: "settings-tab-active", sel: "[role='tab'][aria-selected='true']" },
      { key: "settings-tab-inactive", sel: "[role='tab'][aria-selected='false']" },
    ];
    const results = [];
    for (const s of selectors) {
      const el = document.querySelector(s.sel);
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const fgRaw = parseColor(cs.color);
      const bg = effectiveBg(el);
      const fg = fgRaw ? blend(fgRaw, bg) : { r: 0, g: 0, b: 0, a: 1 };
      const fsPx = parseFloat(cs.fontSize);
      const fw = parseInt(cs.fontWeight, 10) || 400;
      const large = fsPx >= 24 || (fsPx >= 18.66 && fw >= 700);
      results.push({
        key: s.key,
        text: (el.innerText || el.value || "").trim().slice(0, 40),
        fg: rgbStr(fg),
        bg: rgbStr(bg),
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        large,
        ratio: ratio(fg, bg),
        passAA: ratio(fg, bg) >= (large ? 3.0 : 4.5),
      });
    }
    return results;
  });
}

async function auditTargets(page, label) {
  return page.evaluate((ctxLabel) => {
    const items = [];
    const seen = new Set();
    const els = document.querySelectorAll(
      "button, a[href], input:not([type='hidden']):not([hidden]), select, textarea, [role='tab'], [role='button'], [role='radio'], summary"
    );
    for (const el of els) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
      if (el.closest("[hidden]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.classList.contains("skip-link") || el.classList.contains("sr-only")) continue;
      // Exclude checkboxes wrapped inside >=44px labels
      if (el.tagName === "INPUT" && (el.type === "checkbox" || el.type === "radio")) {
        const lbl = el.closest("label");
        if (lbl) {
          const lr = lbl.getBoundingClientRect();
          if (lr.width >= 44 && lr.height >= 44) continue;
        }
      }
      const w = Math.round(r.width * 10) / 10;
      const h = Math.round(r.height * 10) / 10;
      if (w < 44 || h < 44) {
        const name = (el.getAttribute("aria-label") || el.innerText || el.title || el.name || el.tagName).replace(/\s+/g, " ").trim().slice(0, 50);
        const cls = (typeof el.className === "string" ? el.className : "").slice(0, 50);
        const sig = `${el.tagName}|${name}|${Math.round(w)}x${Math.round(h)}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        items.push({ screen: ctxLabel, tag: el.tagName.toLowerCase(), name, cls, w, h });
      }
    }
    return items;
  }, label);
}

async function auditLayout(page) {
  const m = await lib.metrics(page);
  const ov = await lib.overflowers(page);
  const extras = await page.evaluate(() => {
    const nav = document.querySelector("nav[aria-label='Main navigation']");
    const navRect = nav ? nav.getBoundingClientRect() : null;
    const navItems = [...document.querySelectorAll(".app-nav-item, .app-nav-more")].filter(
      (el) => getComputedStyle(el).display !== "none"
    );
    const navLabelsClipped = navItems
      .map((el) => {
        const lbl = el.querySelector(".app-nav-label");
        if (!lbl || getComputedStyle(lbl).display === "none") return null;
        const r = lbl.getBoundingClientRect();
        return lbl.scrollWidth > lbl.clientWidth + 1 || r.right > el.getBoundingClientRect().right + 1
          ? { label: lbl.textContent.trim(), scrollW: lbl.scrollWidth, clientW: lbl.clientWidth }
          : null;
      })
      .filter(Boolean);
    const header = document.querySelector(".app-header");
    const headerOverflow = header ? header.scrollWidth > header.clientWidth + 1 : false;
    const headerClipped = [];
    if (header) {
      const hr = header.getBoundingClientRect();
      for (const el of header.querySelectorAll("button, .app-titles, .app-save")) {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const br = el.getBoundingClientRect();
        if (br.width === 0 || br.height === 0) continue;
        if (br.right > hr.right + 1 || br.left < hr.left - 1) {
          headerClipped.push({
            text: (el.getAttribute("aria-label") || el.innerText || "").trim().slice(0, 30),
            left: Math.round(br.left),
            right: Math.round(br.right),
            hdrRight: Math.round(hr.right),
          });
        }
      }
    }
    const navOverlapMain =
      navRect &&
      document.querySelector(".app-main") &&
      getComputedStyle(nav).position === "fixed" &&
      navRect.top < window.innerHeight
        ? Math.round(document.querySelector(".app-main").getBoundingClientRect().bottom - navRect.top)
        : 0;
    const navCount = document.querySelectorAll("nav").length;
    const mainCount = document.querySelectorAll("main").length;
    const h1Count = document.querySelectorAll("h1").length;
    return {
      navCount,
      mainCount,
      h1Count,
      visibleNavCount: navItems.length,
      visibleNavLabels: navItems.map((el) => (el.getAttribute("aria-label") || el.innerText || "").trim()),
      navRect: navRect ? { x: Math.round(navRect.x), y: Math.round(navRect.y), w: Math.round(navRect.width), h: Math.round(navRect.height) } : null,
      navLabelsClipped,
      headerOverflow,
      headerClipped,
      navOverlapMain,
      docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      appOverflowX: (document.querySelector(".app")?.scrollWidth || 0) - (document.querySelector(".app")?.clientWidth || 0),
      mainOverflowX: (document.querySelector(".app-main")?.scrollWidth || 0) - (document.querySelector(".app-main")?.clientWidth || 0),
    };
  });
  return { metrics: m, overflowers: ov, extras };
}

async function main() {
  const browser = await lib.launch();
  const report = {
    meta: {
      timestamp: new Date().toISOString(),
      mainUrl: lib.MAIN,
      pr92Url: lib.PR92,
      chromeExe: lib.EXE,
      browserVersion: browser.version(),
      seedItemsCount: SEED_ITEMS.length,
    },
    inventory: {},
    responsive: {},
    collapsedRail: {},
    contrast: {},
    targets: {},
    keyboard: {},
    errors: { main: {}, pr92: {} },
    pr92Diffs: {},
    dashboardPrintCheck: {},
    settingsTabCheck: {},
    emptyStateCheck: {},
  };

  try {
    // 1. Fresh empty-profile check on main (light) & capture empty states
    {
      const net = { console: [], pageerrors: [], requestfailed: [], httpErrors: [] };
      const { context, page } = await lib.open(browser, { viewport: lib.VIEWPORTS["1440x900"], url: lib.MAIN });
      attachNetAndErrors(page, net);
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector(".app");
      await page.waitForTimeout(300);
      await lib.shot(page, "main-1440-empty-library-light.png");
      report.emptyStateCheck.library = await page.locator("main").innerText().then((t) => t.slice(0, 300));
      await navClick(page, "Print Queue");
      await lib.shot(page, "main-1440-empty-print-light.png");
      report.emptyStateCheck.print = await page.locator("main").innerText().then((t) => t.slice(0, 300));
      await navClick(page, "Production");
      await lib.shot(page, "main-1440-empty-production-light.png");
      report.emptyStateCheck.production = await page.locator("main").innerText().then((t) => t.slice(0, 300));
      report.errors.main.empty = net;
      await context.close();
    }

    // 2. Seeded main: full screen/destination inventory + Light & Dark screenshots + Contrast + Target Audit + Console/lazy loads
    {
      const net = { console: [], pageerrors: [], requestfailed: [], httpErrors: [] };
      const { context, page } = await lib.open(browser, {
        viewport: lib.VIEWPORTS["1440x900"],
        url: lib.MAIN,
        storage: SEED_STORAGE,
        theme: "light",
      });
      attachNetAndErrors(page, net);
      // Reload after listener attachment to capture initial load errors too
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector(".app");
      await page.waitForTimeout(400);

      // Library (light)
      report.inventory.library = {
        h1: await page.locator("#page-title").innerText(),
        subtitle: await page.locator(".app-subtitle").innerText().catch(() => ""),
      };
      await lib.shot(page, "main-1440-library-light.png");
      report.contrast.light_library = await collectContrast(page);
      report.targets.desktop_library = await auditTargets(page, "library-1440");

      // Add 2 items to queue via UI (Quick Scan / row button) so Print Queue has real items
      await page.keyboard.press("Control+/");
      await page.waitForSelector("#quick-search-input", { timeout: 5000 });
      await lib.shot(page, "main-1440-quicksearch-light.png");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);

      // Click Add to Queue on first visible row or via Quick Search Enter
      for (const q of ["SYN-LEN-001", "SYN-LIG-002", "SYN-AUD-003"]) {
        await page.keyboard.press("Control+/");
        await page.waitForSelector("#quick-search-input", { timeout: 5000 });
        await page.fill("#quick-search-input", q);
        await page.waitForTimeout(200);
        await page.keyboard.press("Enter");
        await page.waitForTimeout(200);
      }

      // Library Item Modal (Add item)
      await page.getByRole("button", { name: "Add item" }).first().click();
      await page.waitForSelector("[role='dialog']", { timeout: 5000 });
      await page.waitForTimeout(250);
      report.inventory.itemModal = await page.locator("[role='dialog'] h2, [role='dialog'] [id]").first().innerText().catch(() => "dialog");
      await lib.shot(page, "main-1440-item-modal-light.png");
      report.targets.desktop_itemModal = await auditTargets(page, "itemModal-1440");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);

      // QR Scan Modal
      const scanQrBtn = page.locator("[data-testid='library-scan-qr']");
      if (await scanQrBtn.isVisible().catch(() => false)) {
        await scanQrBtn.click();
        await page.waitForSelector("[role='dialog']", { timeout: 5000 });
        await page.waitForTimeout(250);
        report.inventory.qrScanModal = await page.locator("[role='dialog'] h2").first().innerText().catch(() => "qr-dialog");
        await lib.shot(page, "main-1440-qrscan-modal-light.png");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);
      } else {
        report.inventory.qrScanModal = "trigger not visible";
      }

      // Designer
      await navClick(page, "Designer");
      await page.waitForTimeout(400);
      report.inventory.designer = {
        h1: await page.locator("#page-title").innerText(),
        subtitle: await page.locator(".app-subtitle").innerText().catch(() => ""),
      };
      await lib.shot(page, "main-1440-designer-light.png");
      report.contrast.light_designer = await collectContrast(page);
      report.targets.desktop_designer = await auditTargets(page, "designer-1440");

      // Print Queue (with 3 queued items)
      await navClick(page, "Print Queue");
      await page.waitForTimeout(400);
      report.inventory.print = {
        h1: await page.locator("#page-title").innerText(),
        subtitle: await page.locator(".app-subtitle").innerText().catch(() => ""),
      };
      await lib.shot(page, "main-1440-print-light.png");
      report.contrast.light_print = await collectContrast(page);
      report.targets.desktop_print = await auditTargets(page, "print-1440");

      // Job history section
      await navClick(page, "Job history");
      await page.waitForTimeout(350);
      report.inventory.jobHistory = {
        h1: await page.locator("#page-title").innerText(),
        expanded: await page.evaluate(() => {
          const el = document.getElementById("job-history");
          return el ? { exists: true, open: el.open ?? el.getAttribute("aria-expanded"), tag: el.tagName } : { exists: false };
        }),
      };
      await lib.shot(page, "main-1440-print-jobhistory-light.png");

      // Verify section
      await navClick(page, "Verify");
      await page.waitForTimeout(350);
      report.inventory.verify = {
        h1: await page.locator("#page-title").innerText(),
        expanded: await page.evaluate(() => {
          const el = document.getElementById("scan-check");
          return el ? { exists: true, open: el.open ?? el.getAttribute("aria-expanded"), tag: el.tagName } : { exists: false };
        }),
      };

      // Import
      await navClick(page, "Import");
      await page.waitForTimeout(400);
      report.inventory.import = {
        h1: await page.locator("#page-title").innerText(),
        subtitle: await page.locator(".app-subtitle").innerText().catch(() => ""),
      };
      await lib.shot(page, "main-1440-import-light.png");
      report.targets.desktop_import = await auditTargets(page, "import-1440");

      // Production + all 6 sub-tools
      await navClick(page, "Production");
      await page.waitForTimeout(400);
      report.inventory.production = {
        h1: await page.locator("#page-title").innerText(),
        subtitle: await page.locator(".app-subtitle").innerText().catch(() => ""),
        tools: await page.locator(".prod-tool").allInnerTexts(),
      };
      await lib.shot(page, "main-1440-production-overview-light.png");
      report.targets.desktop_production = await auditTargets(page, "production-1440");

      // Check Dashboard/Overview "Open print queue & job history" destination!
      const dashBtn = page.getByRole("button", { name: /Open print queue/i }).first();
      await dashBtn.click();
      await page.waitForTimeout(400);
      report.dashboardPrintCheck.main = await page.evaluate(() => ({
        h1: document.querySelector("#page-title")?.innerText,
        jobHistoryExists: Boolean(document.getElementById("job-history")),
        jobHistoryOpen: document.getElementById("job-history")?.open ?? document.getElementById("job-history")?.getAttribute("aria-expanded"),
        jobHistoryTop: document.getElementById("job-history") ? Math.round(document.getElementById("job-history").getBoundingClientRect().top) : null,
        scrollY: Math.round(window.scrollY),
        mainScrollTop: Math.round(document.querySelector(".app-main")?.scrollTop || 0),
        hash: window.location.hash,
      }));

      // Go back to Production & check other sub-tools
      await navClick(page, "Production");
      for (const toolName of ["Verify / lookup", "Dimensions", "Costs", "Placement", "Layout draft"]) {
        await page.locator(".prod-tool", { hasText: toolName }).click();
        await page.waitForTimeout(250);
        const safe = toolName.replace(/[^a-z0-9]/gi, "-").toLowerCase();
        if (toolName === "Dimensions" || toolName === "Layout draft") {
          await lib.shot(page, `main-1440-production-${safe}-light.png`);
        }
      }

      // Settings modal - all 4 tabs
      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      await page.waitForSelector("[role='dialog']", { timeout: 5000 });
      await page.waitForTimeout(250);
      const tabNames = await page.locator("[role='dialog'] [role='tab']").allInnerTexts();
      report.settingsTabCheck.main = {
        count: tabNames.length,
        labels: tabNames,
        orientation: await page.locator("[role='tablist']").getAttribute("aria-orientation"),
      };
      for (const tabLabel of tabNames) {
        await page.locator("[role='dialog'] [role='tab']", { hasText: tabLabel }).click();
        await page.waitForTimeout(250);
        const safe = tabLabel.trim().toLowerCase();
        await lib.shot(page, `main-1440-settings-${safe}-light.png`);
        if (safe === "backup") {
          report.settingsTabCheck.main.backupHasSoftwareUpdate = await page
            .locator("[role='tabpanel']:not([hidden])")
            .innerText()
            .then((t) => /Software update|Automatic updates/i.test(t));
        }
        if (safe === "printing") {
          report.contrast.light_settings_printing = await collectContrast(page);
          report.targets.desktop_settings_printing = await auditTargets(page, "settings-printing-1440");
        }
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);

      // Collapsed desktop rail at 1440 and 1280
      await navClick(page, "Library");
      await page.getByRole("button", { name: "Collapse sidebar" }).click();
      await page.waitForTimeout(300);
      report.collapsedRail["1440x900"] = await auditLayout(page);
      await lib.shot(page, "main-1440-library-collapsed-light.png");
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(250);
      report.collapsedRail["1280x800"] = await auditLayout(page);
      await page.getByRole("button", { name: "Expand sidebar" }).click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(200);

      // Dark theme walkthrough & contrast
      await page.getByRole("button", { name: /Switch to dark mode/ }).click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
      await page.waitForTimeout(300);
      await lib.shot(page, "main-1440-library-dark.png");
      report.contrast.dark_library = await collectContrast(page);

      await navClick(page, "Designer");
      await page.waitForTimeout(300);
      await lib.shot(page, "main-1440-designer-dark.png");
      report.contrast.dark_designer = await collectContrast(page);

      await navClick(page, "Print Queue");
      await page.waitForTimeout(300);
      await lib.shot(page, "main-1440-print-dark.png");
      report.contrast.dark_print = await collectContrast(page);

      await navClick(page, "Production");
      await page.locator(".prod-tool", { hasText: "Overview" }).click();
      await page.waitForTimeout(300);
      await lib.shot(page, "main-1440-production-dark.png");

      await navClick(page, "Import");
      await page.waitForTimeout(300);
      await lib.shot(page, "main-1440-import-dark.png");

      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      await page.waitForSelector("[role='dialog']");
      await page.waitForTimeout(250);
      await lib.shot(page, "main-1440-settings-brand-dark.png");
      report.contrast.dark_settings_brand = await collectContrast(page);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);

      // Quick Search dark
      await page.keyboard.press("Control+/");
      await page.waitForSelector("#quick-search-input");
      await page.waitForTimeout(200);
      await lib.shot(page, "main-1440-quicksearch-dark.png");
      await page.keyboard.press("Escape");

      report.errors.main.seededWalk = net;
      await context.close();
    }

    // 3. Responsive Matrix across all 8 viewports on main (Library, Designer, Print, Production, Import, Settings)
    for (const vp of ALL_VIEWPORTS) {
      const { context, page } = await lib.open(browser, {
        viewport: { width: vp.width, height: vp.height },
        url: lib.MAIN,
        storage: SEED_STORAGE,
        mobile: vp.mobile,
        touch: vp.touch,
      });
      // Seed 2 queue items quickly via Quick Search
      await page.keyboard.press("Control+/");
      await page.waitForSelector("#quick-search-input");
      await page.fill("#quick-search-input", "SYN-LEN-001");
      await page.waitForTimeout(150);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);
      await page.keyboard.press("Control+/");
      await page.waitForSelector("#quick-search-input");
      await page.fill("#quick-search-input", "SYN-LIG-002");
      await page.waitForTimeout(150);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);

      report.responsive[vp.name] = {};
      for (const dest of ["Library", "Designer", "Print Queue", "Import", "Production"]) {
        const via = await navClick(page, dest);
        await page.waitForTimeout(300);
        const key = dest.toLowerCase().replace(/\s+/g, "_");
        report.responsive[vp.name][key] = { via, ...(await auditLayout(page)) };

        // Save key viewport screenshots
        if (
          (vp.name === "320x568" && ["Library", "Designer", "Print Queue", "Production"].includes(dest)) ||
          (vp.name === "390x844" && ["Library", "Designer", "Print Queue", "Import", "Production"].includes(dest)) ||
          (vp.name === "768x1024" && ["Library", "Designer", "Print Queue"].includes(dest)) ||
          (vp.name === "1024x768" && ["Library", "Designer"].includes(dest)) ||
          (vp.name === "1280x800" && ["Library"].includes(dest)) ||
          (vp.name === "1920x1080" && ["Library"].includes(dest))
        ) {
          await lib.shot(page, `main-${vp.name}-${key}-light.png`);
        }
        if (vp.name === "390x844" && dest === "Library") {
          report.targets.phone_library = await auditTargets(page, "library-390");
        }
        if (vp.name === "390x844" && dest === "Designer") {
          report.targets.phone_designer = await auditTargets(page, "designer-390");
        }
        if (vp.name === "390x844" && dest === "Print Queue") {
          report.targets.phone_print = await auditTargets(page, "print-390");
        }
      }

      // Check phone More sheet at 320 and 390
      if (vp.width < 768) {
        await page.locator("nav[aria-label='Main navigation']").getByRole("button", { name: "More", exact: true }).click();
        await page.waitForSelector(".app-more-list");
        await page.waitForTimeout(200);
        report.responsive[vp.name].moreSheet = {
          items: await page.locator(".app-more-item").allInnerTexts(),
          ...(await auditLayout(page)),
        };
        await lib.shot(page, `main-${vp.name}-more-sheet-light.png`);
        if (vp.name === "390x844") {
          report.targets.phone_moreSheet = await auditTargets(page, "moreSheet-390");
        }
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);
      }

      // Check Settings modal responsiveness at 320, 390, 768, 1024, 1440
      if (["320x568", "390x844", "768x1024", "1024x768", "1440x900"].includes(vp.name)) {
        await page.getByRole("button", { name: "App Settings & Branding" }).click();
        await page.waitForSelector("[role='dialog']");
        await page.waitForTimeout(250);
        const tabRects = await page.evaluate(() => {
          const list = document.querySelector("[role='tablist']");
          const lr = list.getBoundingClientRect();
          const tabs = [...list.querySelectorAll("[role='tab']")].map((t) => {
            const r = t.getBoundingClientRect();
            return { label: t.innerText.trim(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) };
          });
          return {
            orientation: list.getAttribute("aria-orientation"),
            listRect: { x: Math.round(lr.x), y: Math.round(lr.y), w: Math.round(lr.width), h: Math.round(lr.height), right: Math.round(lr.right) },
            listScrollW: list.scrollWidth,
            listClientW: list.clientWidth,
            tabs,
          };
        });
        report.responsive[vp.name].settings = { tabRects, dialogRect: await page.locator("[role='dialog']").boundingBox() };
        if (["320x568", "390x844", "768x1024"].includes(vp.name)) {
          await lib.shot(page, `main-${vp.name}-settings-brand-light.png`);
        }
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);
      }

      await context.close();
    }

    // 4. Keyboard walk & Shortcuts test on main
    {
      const { context, page } = await lib.open(browser, {
        viewport: lib.VIEWPORTS["1440x900"],
        url: lib.MAIN,
        storage: SEED_STORAGE,
      });
      // Tab order from top
      const tabStops = [];
      for (let i = 0; i < 14; i += 1) {
        await page.keyboard.press("Tab");
        const info = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el) return null;
          const cs = getComputedStyle(el);
          return {
            tag: el.tagName.toLowerCase(),
            label: (el.getAttribute("aria-label") || el.innerText || el.title || "").replace(/\s+/g, " ").trim().slice(0, 40),
            cls: (typeof el.className === "string" ? el.className : "").slice(0, 40),
            outline: cs.outline,
            outlineStyle: cs.outlineStyle,
            outlineWidth: cs.outlineWidth,
            boxShadow: cs.boxShadow,
            focusVisible: el.matches(":focus-visible"),
          };
        });
        tabStops.push(info);
      }
      report.keyboard.tabStops = tabStops;

      // Shortcuts
      const shortcuts = {};
      await page.locator("body").click({ position: { x: 10, y: 10 } });
      await page.keyboard.press("Escape");
      // Bare "/" check (tooltip claims press '/')
      await page.evaluate(() => document.activeElement?.blur?.());
      await page.keyboard.press("/");
      await page.waitForTimeout(200);
      shortcuts.bareSlashOpensQuickSearch = await page.locator("#quick-search-input").isVisible().catch(() => false);
      if (shortcuts.bareSlashOpensQuickSearch) await page.keyboard.press("Escape");

      // Ctrl+/ check
      await page.keyboard.press("Control+/");
      await page.waitForTimeout(200);
      shortcuts.ctrlSlashOpensQuickSearch = await page.locator("#quick-search-input").isVisible().catch(() => false);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      shortcuts.escClosesQuickSearch = !(await page.locator("#quick-search-input").isVisible().catch(() => false));
      shortcuts.focusAfterQuickSearchEsc = await page.evaluate(() => document.activeElement?.tagName + ":" + (document.activeElement?.getAttribute("aria-label") || document.activeElement?.innerText || "").slice(0, 30));

      // Alt+1..5
      shortcuts.altPages = {};
      for (const [key, expected] of [
        ["Alt+2", "Designer"],
        ["Alt+3", "Print Queue"],
        ["Alt+4", "Import"],
        ["Alt+5", "Production"],
        ["Alt+1", "Library"],
      ]) {
        await page.keyboard.press(key);
        await page.waitForTimeout(200);
        shortcuts.altPages[key] = {
          expected,
          actual: await page.locator("#page-title").innerText(),
          focusedTag: await page.evaluate(() => document.activeElement?.tagName + "#" + (document.activeElement?.id || "")),
        };
      }

      // Ctrl+, opens settings & Arrow navigation inside Settings tablist & Escape closes
      await page.keyboard.press("Control+,");
      await page.waitForTimeout(250);
      shortcuts.ctrlCommaOpensSettings = await page.locator("[role='dialog']").isVisible().catch(() => false);
      // Alt+2 while dialog open should be ignored!
      await page.keyboard.press("Alt+2");
      await page.waitForTimeout(150);
      shortcuts.altIgnoredWhileSettingsOpen = (await page.locator("#page-title").innerText()) === "Library";
      // Focus Brand tab, press ArrowRight -> Printing, End -> Updates, Home -> Brand
      await page.locator("[role='tab']", { hasText: "Brand" }).focus();
      await page.keyboard.press("ArrowRight");
      shortcuts.tabArrowRight = await page.locator("[role='tab'][aria-selected='true']").innerText();
      await page.keyboard.press("End");
      shortcuts.tabEnd = await page.locator("[role='tab'][aria-selected='true']").innerText();
      await page.keyboard.press("Home");
      shortcuts.tabHome = await page.locator("[role='tab'][aria-selected='true']").innerText();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      shortcuts.escClosesSettings = !(await page.locator("[role='dialog']").isVisible().catch(() => false));

      report.keyboard.shortcuts = shortcuts;
      await context.close();
    }

    // 5. PR #92 candidate (`d60d2e2` on 4401) comparison pass
    {
      const net = { console: [], pageerrors: [], requestfailed: [], httpErrors: [] };
      const { context, page } = await lib.open(browser, {
        viewport: lib.VIEWPORTS["1440x900"],
        url: lib.PR92,
        storage: SEED_STORAGE,
      });
      attachNetAndErrors(page, net);
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector(".app");
      await page.waitForTimeout(350);

      for (const dest of ["Library", "Designer", "Print Queue", "Import", "Production"]) {
        await navClick(page, dest);
        await page.waitForTimeout(300);
      }
      // Capture PR #92 Production Verify / lookup (batch scan disclosure)
      await page.locator(".prod-tool", { hasText: "Verify / lookup" }).click();
      await page.waitForTimeout(250);
      report.pr92Diffs.hasBatchScanVerify = await page.locator("[data-testid='batch-scan-verify']").isVisible().catch(() => false);
      if (report.pr92Diffs.hasBatchScanVerify) {
        await page.locator("[data-testid='batch-scan-verify'] summary").click();
        await page.waitForTimeout(200);
      }
      await lib.shot(page, "pr92-1440-production-verify-light.png");

      // PR #92 Overview dashboard print button check
      await page.locator(".prod-tool", { hasText: "Overview" }).click();
      await page.waitForTimeout(200);
      await page.getByRole("button", { name: /Open print queue/i }).first().click();
      await page.waitForTimeout(350);
      report.dashboardPrintCheck.pr92 = await page.evaluate(() => ({
        h1: document.querySelector("#page-title")?.innerText,
        jobHistoryOpen: document.getElementById("job-history")?.open ?? document.getElementById("job-history")?.getAttribute("aria-expanded"),
      }));

      // PR #92 Settings modal Printing tab (Reset printing defaults + disclosures)
      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      await page.waitForSelector("[role='dialog']");
      const tabNames = await page.locator("[role='dialog'] [role='tab']").allInnerTexts();
      report.settingsTabCheck.pr92 = { count: tabNames.length, labels: tabNames };
      await page.locator("[role='dialog'] [role='tab']", { hasText: "Printing" }).click();
      await page.waitForTimeout(250);
      report.pr92Diffs.hasResetPrintingDefaults = await page.getByRole("button", { name: /Reset printing defaults/i }).isVisible().catch(() => false);
      report.pr92Diffs.hasCalibrationDisclosures = await page.locator("[data-testid='settings-printer-calibration']").isVisible().catch(() => false);
      await lib.shot(page, "pr92-1440-settings-printing-light.png");
      await page.keyboard.press("Escape");

      report.pr92Diffs.layout1440 = await auditLayout(page);
      report.errors.pr92.seededWalk = net;
      await context.close();
    }

    // 6. PR #92 phone 390 check (quick regression parity)
    {
      const { context, page } = await lib.open(browser, {
        viewport: { width: 390, height: 844 },
        url: lib.PR92,
        storage: SEED_STORAGE,
        mobile: true,
        touch: true,
      });
      await page.waitForTimeout(250);
      report.pr92Diffs.layout390_library = await auditLayout(page);
      await page.getByRole("button", { name: "App Settings & Branding" }).click();
      await page.waitForSelector("[role='dialog']");
      await page.locator("[role='dialog'] [role='tab']", { hasText: "Printing" }).click();
      await page.waitForTimeout(250);
      report.pr92Diffs.layout390_settingsPrinting = await auditLayout(page);
      await lib.shot(page, "pr92-390-settings-printing-light.png");
      await context.close();
    }
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(lib.OUT, "audit-ui-report.json"), JSON.stringify(report, null, 2));
  console.log("WROTE audit-ui-report.json successfully");
}

main().catch((err) => {
  console.error("AUDIT SCRIPT FAILED:", err);
  process.exit(1);
});
