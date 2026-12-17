import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio";
const CHROME_EXE = "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules/playwright");

const entry = `
import React, { useState } from "${MAIN_WT.replace(/\\/g, "/")}/node_modules/react/index.js";
import { createRoot } from "${MAIN_WT.replace(/\\/g, "/")}/node_modules/react-dom/client.js";
import { StickerRender } from "${MAIN_WT.replace(/\\/g, "/")}/src/components/sticker/StickerRender.jsx";
import { DEFAULT_SETTINGS } from "${MAIN_WT.replace(/\\/g, "/")}/src/config/tokens.ts";
import { STICKER_FONT_FACE_CSS } from "${MAIN_WT.replace(/\\/g, "/")}/src/config/stickerFont.js";
import { customTemplateId } from "${MAIN_WT.replace(/\\/g, "/")}/src/utils/customTemplate.js";
const s = document.createElement("style"); s.textContent = STICKER_FONT_FACE_CSS; document.head.appendChild(s);
const VALID_CUSTOM = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40"><rect width="60" height="40" fill="#00aa44"/></svg>');
const BASE = { ...DEFAULT_SETTINGS, codeOnSmallLabels: true };
const BAR_ITEM = { id: "b1", name: "Amaran 300c LED Light", sku: "LGT-AMA-300C-01", category: "Lighting" };
const CAM_ITEM = { id: "c1", name: "Sony FX3A Camera Kit", sku: "CAM-FX3-01", category: "Camera", serial_number: "FX3-0048291", qr_url: "https://babinrentals.com/products/sony-fx3a-camera-kit" };
function App() {
  const [logo, setLogo] = useState("data:image/png;base64,INVALID");
  return (
    <div>
      <button id="fix-logo" onClick={() => setLogo(VALID_CUSTOM)}>fix</button>
      <div id="latch-test"><StickerRender templateId="t3" item={CAM_ITEM} scale={3.78} codeType="qr" settings={{ ...BASE, customLogo: logo }} /></div>
      <div id="bar-t2m"><StickerRender templateId="t2m" item={BAR_ITEM} scale={3.78} codeType="barcode" settings={BASE} /></div>
      <div id="bar-t3"><StickerRender templateId="t3" item={BAR_ITEM} scale={3.78} codeType="barcode" settings={BASE} /></div>
      <div id="bar-t4"><StickerRender templateId="t4" item={BAR_ITEM} scale={3.78} codeType="barcode" settings={BASE} /></div>
      <div id="bar-t2m-short"><StickerRender templateId="t2m" item={{ ...BAR_ITEM, sku: "C-1" }} scale={3.78} codeType="barcode" settings={BASE} /></div>
      <div id="clip-rounded"><StickerRender templateId={customTemplateId({ shape: "rounded", w: 55, h: 30, radius: 2 })} item={CAM_ITEM} scale={3.78} theme="warning" codeType="qr" settings={BASE} /></div>
      <div id="clip-t4"><StickerRender templateId="t4" item={CAM_ITEM} scale={3.78} theme="light" codeType="qr" settings={BASE} /></div>
      <div id="clip-tall"><StickerRender templateId={customTemplateId({ shape: "rect", w: 45, h: 100, radius: 0 })} item={CAM_ITEM} scale={3.78} theme="warning" codeType="qr" settings={BASE} /></div>
      <div id="hdr-t3-left"><StickerRender templateId="t3" item={CAM_ITEM} scale={3.78} logoPlacement="left" settings={BASE} /></div>
      <div id="hdr-t3-header"><StickerRender templateId="t3" item={CAM_ITEM} scale={3.78} logoPlacement="header" settings={BASE} /></div>
      <div id="hdr-t4-left"><StickerRender templateId="t4" item={CAM_ITEM} scale={3.78} codeType="barcode" logoPlacement="left" settings={BASE} /></div>
      <div id="hdr-t4-header"><StickerRender templateId="t4" item={CAM_ITEM} scale={3.78} codeType="barcode" logoPlacement="header" settings={BASE} /></div>
      <div id="no-web-t3"><StickerRender templateId="t3" item={CAM_ITEM} scale={3.78} settings={BASE} qrConfig={{ mode: "sku-only", showWebsite: false }} /></div>
      <div id="no-phone-t3"><StickerRender templateId="t3" item={CAM_ITEM} scale={3.78} showPhone={false} settings={BASE} /></div>
      <div id="tcr-long-h"><StickerRender templateId="tcr" item={{ ...CAM_ITEM, name: "Samyang V-AF Cine Set", sku: "LNS-SAMYANG-VAF-100MM-01" }} scale={3.78} settings={BASE} qrConfig={{ mode: "dual-purpose", errorCorrectionLevel: "H", sizePreset: "auto", placement: "right" }} /></div>
      <div id="tov-long-h"><StickerRender templateId="tov" item={{ ...CAM_ITEM, name: "Samyang V-AF Cine Set", sku: "LNS-SAMYANG-VAF-100MM-01" }} scale={3.78} settings={BASE} qrConfig={{ mode: "dual-purpose", errorCorrectionLevel: "H", sizePreset: "auto", placement: "right" }} /></div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
`;

fs.writeFileSync(path.join(OUT_DIR, "_probe_entry.jsx"), entry);
execFileSync("node", [
  path.join(MAIN_WT, "node_modules/esbuild/bin/esbuild"),
  path.join(OUT_DIR, "_probe_entry.jsx"),
  "--bundle",
  "--format=iife",
  "--jsx=automatic",
  `--alias:react=${path.join(MAIN_WT, "node_modules/react")}`,
  `--alias:react-dom=${path.join(MAIN_WT, "node_modules/react-dom")}`,
  "--define:process.env.NODE_ENV='\"production\"'",
  `--outfile=${path.join(OUT_DIR, "_probe_bundle.js")}`,
]);
fs.writeFileSync(
  path.join(OUT_DIR, "_probe.html"),
  '<!doctype html><html><body><div id="root"></div><script src="./_probe_bundle.js"></script></body></html>'
);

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
await new Promise((r) => srv.listen(4413, "127.0.0.1", r));
const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
  await page.goto("http://127.0.0.1:4413/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const before = await page.evaluate(() => {
    const s = document.querySelector("#latch-test img")?.getAttribute("src") || "";
    return { isValidCustom: s.startsWith("data:image/svg+xml"), srcPrefix: s.slice(0, 40) };
  });
  await page.click("#fix-logo");
  await page.waitForTimeout(250);
  const after = await page.evaluate(() => {
    const s = document.querySelector("#latch-test img")?.getAttribute("src") || "";
    return { isValidCustom: s.startsWith("data:image/svg+xml"), srcPrefix: s.slice(0, 40) };
  });
  const probe = await page.evaluate(() => {
    const mm = (px) => +(px / 3.78).toFixed(2);
    const bars = ["bar-t2m", "bar-t3", "bar-t4", "bar-t2m-short"].map((id) => {
      const svg = document.querySelector(`#${id} svg[aria-label^="Barcode for"]`);
      if (!svg) return { id, missing: true };
      const r = svg.getBoundingClientRect();
      const parentR = svg.parentElement.getBoundingClientRect();
      const rects = svg.querySelectorAll("rect");
      return {
        id,
        wAttr: svg.getAttribute("width"),
        hAttr: svg.getAttribute("height"),
        viewBox: svg.getAttribute("viewBox"),
        styleHeight: svg.style.height,
        wPx: +r.width.toFixed(1),
        hPx: +r.height.toFixed(1),
        wMm: mm(r.width),
        hMm: mm(r.height),
        parentWMm: mm(parentR.width),
        parentHMm: mm(parentR.height),
        rectCount: rects.length,
        svgClipped: r.width > parentR.width + 0.5 || r.height > parentR.height + 0.5,
      };
    });
    const clips = ["clip-rounded", "clip-t4", "clip-tall"].map((id) => {
      const frame = document.querySelector(`#${id}`).firstElementChild;
      const fr = frame.getBoundingClientRect();
      const overflows = [];
      for (const el of frame.querySelectorAll("div")) {
        if (el.children.length > 0) continue;
        const t = (el.textContent || "").trim();
        if (!t) continue;
        const r = el.getBoundingClientRect();
        const sw = el.scrollWidth,
          cw = el.clientWidth;
        if (r.right > fr.right + 0.5 || sw > cw + 0.5) {
          overflows.push({ text: t, pastFrameRightMm: mm(r.right - fr.right), selfOverflowMm: mm(sw - cw) });
        }
      }
      return { id, frameMm: `${mm(fr.width)}x${mm(fr.height)}`, overflows };
    });
    const headerIdentical = {
      t3: document.querySelector("#hdr-t3-left").innerHTML === document.querySelector("#hdr-t3-header").innerHTML,
      t4: document.querySelector("#hdr-t4-left").innerHTML === document.querySelector("#hdr-t4-header").innerHTML,
    };
    const footerToggles = {
      noWebT3Text: Array.from(document.querySelectorAll("#no-web-t3 div"))
        .filter((d) => d.children.length === 0)
        .map((d) => d.textContent),
      noPhoneT3Text: Array.from(document.querySelectorAll("#no-phone-t3 div"))
        .filter((d) => d.children.length === 0)
        .map((d) => d.textContent),
    };
    const qrEc = ["tcr-long-h", "tov-long-h"].map((id) => {
      const svg = document.querySelector(`#${id} svg[aria-label="Scan QR"]`);
      const vb = svg?.getAttribute("viewBox");
      const r = svg?.getBoundingClientRect();
      const totalMods = vb ? Number(vb.split(" ")[2]) : 0;
      const modMm = totalMods ? r.width / totalMods / 3.78 : 0;
      return { id, viewBox: vb, wMm: r ? mm(r.width) : 0, moduleMm: +modMm.toFixed(3) };
    });
    return { bars, clips, headerIdentical, footerToggles, qrEc };
  });
  const out = { customLogoLatch: { before, after }, ...probe };
  fs.writeFileSync(path.join(OUT_DIR, "probe_metrics.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
} finally {
  await browser.close();
  srv.close();
}
