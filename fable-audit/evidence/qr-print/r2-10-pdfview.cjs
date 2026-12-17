// Renders a generated PDF with Chromium's own PDF viewer (headless=new) and screenshots it, to see what the PDF holds.
const L = require("./lib.cjs"); const fs = require("fs"); const { chromium } = require(L.NM + "playwright");
(async () => {
  const [pdf, out, zoom = "400"] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe", headless: false, args: ["--headless=new"] });
  const page = await browser.newPage({ viewport: { width: 3400, height: 4800 } });
  await page.goto("file:///" + (L.OUT + "/" + pdf).replace(/\\/g, "/") + `#zoom=${zoom}&toolbar=0&navpanes=0&scrollbar=0`);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${L.OUT}/${out}` });
  console.log("saved", out);
  await browser.close();
})().catch((e) => { console.log("FAILED", String(e).slice(0, 400)); process.exit(1); });
