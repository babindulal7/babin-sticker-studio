import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio";
const CHROME_EXE = "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules/playwright");

const srv = http.createServer((req, res) => {
  const p = req.url.split("?")[0];
  const fp = path.join(OUT_DIR, p === "/" ? "_probe.html" : p);
  if (!fs.existsSync(fp)) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "Content-Type": fp.endsWith(".js") ? "application/javascript" : "text/html" });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => srv.listen(4414, "127.0.0.1", r));
const b = await chromium.launch({ executablePath: CHROME_EXE, headless: true });
try {
  const page = await b.newPage({ viewport: { width: 1200, height: 1200 } });
  await page.goto("http://127.0.0.1:4414/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.click("#fix-logo");
  await page.waitForTimeout(200);
  const res = await page.evaluate(() => {
    const mm = (px) => +(px / 3.78).toFixed(2);
    const src = document.querySelector("#latch-test img")?.getAttribute("src") || "";
    const cr = document.querySelector("#clip-rounded").firstElementChild;
    const qr = cr.querySelector('svg[aria-label="Scan QR"]').getBoundingClientRect();
    const cat = Array.from(cr.querySelectorAll("div")).find((d) => d.children.length === 0 && d.textContent === "CAMERA");
    const catR = cat.getBoundingClientRect();
    const badge = cr.querySelector('svg[viewBox="0 0 24 24"]').getBoundingClientRect();
    const frameR = cr.getBoundingClientRect();
    const logoR = cr.querySelector("img").getBoundingClientRect();
    return {
      customLogoContainsGreenAfterFix: src.includes("00aa44"),
      roundedClip: {
        frameWMm: mm(frameR.width),
        logoRightMm: mm(logoR.right - frameR.left),
        badgeLeftMm: mm(badge.left - frameR.left),
        catLeftMm: mm(catR.left - frameR.left),
        catRightMm: mm(catR.right - frameR.left),
        qrLeftMm: mm(qr.left - frameR.left),
        catPastQrMm: mm(catR.right - qr.left),
        catPastFrameMm: mm(catR.right - frameR.right),
      },
      // Also check t4 barcode SVG position/size
      barT4Inner: (() => {
        const t4 = document.querySelector("#bar-t4").firstElementChild;
        const fr = t4.getBoundingClientRect();
        const svg = t4.querySelector('svg[aria-label^="Barcode for"]');
        const sr = svg.getBoundingClientRect();
        const lr = t4.querySelector("img").getBoundingClientRect();
        return {
          logoMm: `${mm(lr.width)}x${mm(lr.height)}`,
          barMm: `${mm(sr.width)}x${mm(sr.height)}`,
          barTopMm: mm(sr.top - fr.top),
          barLeftMm: mm(sr.left - fr.left),
          barRightMm: mm(sr.right - fr.left),
        };
      })(),
    };
  });
  console.log(JSON.stringify(res, null, 2));
} finally {
  await b.close();
  srv.close();
}
