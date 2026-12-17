// Shared helpers for the UI audit scripts. Read-only against the served builds; synthetic data only.
const path = require("path");
const { chromium } = require("C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules/playwright");

const EXE = "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
const MAIN = "http://127.0.0.1:4400/";
const PR92 = "http://127.0.0.1:4401/";
const OUT = __dirname;

const VIEWPORTS = {
  "1280x800": { width: 1280, height: 800 },
  "1440x900": { width: 1440, height: 900 },
  "1920x1080": { width: 1920, height: 1080 },
  "1024x768": { width: 1024, height: 768 },
  "820x1180": { width: 820, height: 1180 },
  "390x844": { width: 390, height: 844 },
};

async function launch() {
  return chromium.launch({ executablePath: EXE });
}

/**
 * Opens a fresh context. opts: { viewport, dsf, theme, storage (object of localStorage key -> value), touch, url, reducedMotion }
 */
async function open(browser, opts = {}) {
  const viewport = opts.viewport || VIEWPORTS["1440x900"];
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: opts.dsf || 1,
    hasTouch: Boolean(opts.touch),
    isMobile: Boolean(opts.mobile),
    reducedMotion: opts.reducedMotion || "no-preference",
  });
  const storage = { ...(opts.storage || {}) };
  if (opts.theme) storage.__theme = opts.theme;
  await context.addInitScript((seed) => {
    try {
      if (window.localStorage.getItem("__audit_seeded") === "1") return;
      for (const [k, v] of Object.entries(seed)) {
        if (k === "__theme") continue;
        window.localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
      }
      window.localStorage.setItem("__audit_seeded", "1");
    } catch (e) {}
  }, storage);
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.goto(opts.url || MAIN, { waitUntil: "networkidle" });
  await page.waitForSelector(".app", { timeout: 15000 });
  if (opts.theme === "dark") {
    const isDark = await page.evaluate(() => document.documentElement.dataset.theme === "dark");
    if (!isDark) await page.getByRole("button", { name: /Switch to dark mode/ }).click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  }
  return { context, page, errors };
}

const shot = (page, name, extra = {}) => page.screenshot({ path: path.join(OUT, name), ...extra });

/** Synthetic library items. */
function makeItems(n, { long = false } = {}) {
  const cats = ["Camera", "Lens", "Lighting", "Audio", "Grip", "Monitor", "Power", "Storage"];
  const out = [];
  for (let i = 1; i <= n; i += 1) {
    const cat = cats[i % cats.length];
    const longName =
      long && i % 5 === 0
        ? `Synthetic Extremely Long Equipment Name Number ${i} With Accessories Cage Rails Matte Box And Wireless Follow Focus Bundle`
        : `Synthetic ${cat} Unit ${String(i).padStart(3, "0")}`;
    out.push({
      id: `syn-${i}`,
      sku: long && i % 7 === 0 ? `SYN-${cat.toUpperCase()}-LONGSKU-${String(i).padStart(5, "0")}-X` : `SYN-${cat.slice(0, 3).toUpperCase()}-${String(i).padStart(3, "0")}`,
      name: longName,
      category: cat,
      qr_url: `https://example.test/items/SYN-${i}`,
      isPrinted: i % 3 === 0,
    });
  }
  return out;
}

/** Layout metrics for the current document. */
async function metrics(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const app = document.querySelector(".app");
    const main = document.querySelector(".app-main");
    const r = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    };
    return {
      inner: { w: window.innerWidth, h: window.innerHeight },
      doc: { scrollW: de.scrollWidth, clientW: de.clientWidth, scrollH: de.scrollHeight, clientH: de.clientHeight },
      app: app && { scrollW: app.scrollWidth, clientW: app.clientWidth, scrollH: app.scrollHeight, clientH: app.clientHeight, nav: app.dataset.nav, collapsed: app.dataset.desktopCollapsed || null },
      main: main && { scrollW: main.scrollWidth, clientW: main.clientWidth, scrollH: main.scrollHeight, clientH: main.clientHeight, rect: r(main) },
      side: r(document.querySelector(".app-side")),
      header: r(document.querySelector(".app-header")),
    };
  });
}

/** Elements whose own box overflows horizontally or pokes outside the viewport. */
async function overflowers(page) {
  return page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    for (const el of document.querySelectorAll(".app *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      const scrollable = el.scrollWidth - el.clientWidth > 1 && /(auto|scroll)/.test(cs.overflowX);
      const outside = b.right > vw + 1 || b.left < -1;
      if (scrollable || outside) {
        out.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || "").toString().slice(0, 80),
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
          left: Math.round(b.left),
          right: Math.round(b.right),
          kind: scrollable ? "h-scroll" : "outside",
        });
      }
    }
    return out.slice(0, 60);
  });
}

module.exports = { chromium, EXE, MAIN, PR92, OUT, VIEWPORTS, launch, open, shot, makeItems, metrics, overflowers };
