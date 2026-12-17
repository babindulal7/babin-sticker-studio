const { chromium } = require("C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules/playwright");
const path = require("path");
const URL = "http://127.0.0.1:4400/";
const EXE = "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
const DIR = __dirname;
async function launch(args = []) { return chromium.launch({ executablePath: EXE, args: ["--enable-precise-memory-info", ...args] }); }
async function open(browser, { seed, viewport } = {}) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const logs = []; page.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.type() + ": " + m.text().slice(0, 300)); });
  page.on("pageerror", (e) => logs.push("pageerror: " + String(e).slice(0, 300)));
  if (seed) await page.addInitScript((s) => { if (!sessionStorage.getItem("__seeded")) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem("__seeded", "1"); } }, seed);
  await page.goto(URL);
  await page.locator("nav").first().waitFor();
  return { ctx, page, logs };
}
const nav = (page, name) => page.locator("nav").getByRole("button", { name }).first().click();
const items = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_items") || "null"));
const queue = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("babin_sticker_queue") || "null"));
async function mapState(page) {
  return page.evaluate(() => [...document.querySelectorAll("select[aria-label^='Spreadsheet column for']")].map((s) => { const tr = s.closest("tr"); return { field: s.getAttribute("aria-label").replace("Spreadsheet column for ", ""), value: s.value, sample: tr?.querySelector(".imp-sample")?.textContent, status: tr?.lastElementChild?.textContent }; }));
}
async function previewState(page) {
  return page.evaluate(() => ({
    tiles: [...document.querySelectorAll(".imp-tile")].map((t) => t.textContent),
    alerts: [...document.querySelectorAll("[role=alert], .ui-alert, .ui-inline-alert")].map((a) => a.textContent.slice(0, 400)),
    rows: [...document.querySelectorAll(".imp-table tbody tr")].slice(0, 60).map((tr) => ({ checked: tr.querySelector("input[type=checkbox]")?.checked, disabled: tr.querySelector("input[type=checkbox]")?.disabled, cells: [...tr.children].slice(1, -1).map((td) => td.textContent.slice(0, 160)) })),
    confirm: [...document.querySelectorAll("button")].find((b) => /Confirm Safe Merge/.test(b.textContent))?.textContent,
    confirmDisabled: [...document.querySelectorAll("button")].find((b) => /Confirm Safe Merge/.test(b.textContent))?.disabled,
    reason: document.querySelector(".imp-reason")?.textContent,
    copiesOpt: document.querySelector("[data-testid=copies-queue-option]")?.textContent,
  }));
}
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll(".app-toast-region *")].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => e.textContent.trim()));
module.exports = { launch, open, nav, items, queue, mapState, previewState, toasts, DIR, URL, path };
