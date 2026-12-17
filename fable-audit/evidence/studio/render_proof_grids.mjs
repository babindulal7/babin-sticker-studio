import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio";
const PW_PATH = "C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules/playwright";
const CHROME_EXE = "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";

const require = createRequire(import.meta.url);
const { chromium } = require(PW_PATH);

const entryFile = path.join(OUT_DIR, "_proof_entry.jsx");
const bundleJs = path.join(OUT_DIR, "_proof_bundle.js");
const htmlFile = path.join(OUT_DIR, "_proof_harness.html");

// Import real StickerRender, LayoutArtwork, fonts, tokens, and textFit directly from audit-main-wt (read-only).
const entryCode = `
import React from ${JSON.stringify(path.join(MAIN_WT, "node_modules/react/index.js").replace(/\\/g, "/"))};
import { createRoot } from ${JSON.stringify(path.join(MAIN_WT, "node_modules/react-dom/client.js").replace(/\\/g, "/"))};
import { StickerRender } from ${JSON.stringify(path.join(MAIN_WT, "src/components/sticker/StickerRender.jsx").replace(/\\/g, "/"))};
import { LayoutArtwork } from ${JSON.stringify(path.join(MAIN_WT, "src/components/production/LayoutArtwork.jsx").replace(/\\/g, "/"))};
import { TEMPLATES, TEMPLATE_IDS, DEFAULT_SETTINGS, layoutTemplate } from ${JSON.stringify(path.join(MAIN_WT, "src/config/tokens.ts").replace(/\\/g, "/"))};
import { STICKER_FONT_FACE_CSS } from ${JSON.stringify(path.join(MAIN_WT, "src/config/stickerFont.js").replace(/\\/g, "/"))};
import { DEFAULT_LAYOUT_DRAFT } from ${JSON.stringify(path.join(MAIN_WT, "src/utils/layoutDraft.js").replace(/\\/g, "/"))};
import { markShortenedText } from ${JSON.stringify(path.join(MAIN_WT, "src/utils/textFit.js").replace(/\\/g, "/"))};
import { customTemplateId } from ${JSON.stringify(path.join(MAIN_WT, "src/utils/customTemplate.js").replace(/\\/g, "/"))};

// Inject sticker font CSS so rendered typography matches production exactly.
if (typeof STICKER_FONT_FACE_CSS === "string" && STICKER_FONT_FACE_CSS.length > 0) {
  const s = document.createElement("style");
  s.textContent = STICKER_FONT_FACE_CSS;
  document.head.appendChild(s);
}

const BASE_SETTINGS = {
  ...DEFAULT_SETTINGS,
  codeOnSmallLabels: true,
};

const STD_ITEM = {
  id: "syn-1",
  name: "Sony FX3A Camera Kit",
  sku: "CAM-FX3-01",
  category: "Camera",
  serial_number: "FX3-0048291",
  qr_url: "https://babinrentals.com/products/sony-fx3a-camera-kit",
};

const STRESS_ITEMS = {
  short: {
    id: "st-short",
    name: "FX3",
    sku: "C-1",
    category: "Camera",
    qr_url: "https://babinrentals.com/products/fx3",
  },
  long: {
    id: "st-long",
    name: "Samyang V-AF Cine Autofocus Prime Lens Set (24mm, 35mm, 45mm, 75mm, 100mm) – Sony E-Mount",
    sku: "LNS-SAMYANG-VAF-100MM-01",
    category: "Lens",
    serial_number: "SY-2026-99887766",
    qr_url: "https://babinrentals.com/products/samyang-v-af-cine-autofocus-prime-lens-set-sony-e-mount",
  },
  unicode: {
    id: "st-uni",
    name: "Desview S14-HDR 14″ Monitor — 360° Éclairage 600×",
    sku: "MON-DESV-S14-01",
    category: "Monitor",
    serial_number: "DV-14″-001",
  },
  contents: {
    id: "st-case",
    name: "Pelican 1510 Camera Case",
    sku: "CAS-PEL-1510-01",
    category: "Case",
    contents: "1x Sony FX3A Body\\n2x V-Mount 222Wh Battery\\n1x Top Handle XLR\\n3x CFexpress Type A",
    cableLength: "15m / 50ft",
    serial_number: "PEL-5541",
    qr_url: "https://babinrentals.com/products/pelican-1510-camera-case",
  },
  barcode: {
    id: "st-bar",
    name: "Amaran 300c LED Light",
    sku: "LGT-AMA-300C-01",
    category: "Lighting",
  },
};

function Cell({ label, sub, testId, children }) {
  return (
    <div
      data-audit-cell={testId}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        padding: 10,
        background: "#ffffff",
        border: "1px solid #d1d5db",
        borderRadius: 6,
        alignItems: "flex-start",
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 700, color: "#111827", fontFamily: "system-ui, sans-serif", lineHeight: 1.2 }}>
        {label}
      </div>
      {sub && (
        <div style={{ fontSize: 10, color: "#4b5563", fontFamily: "ui-monospace, monospace", lineHeight: 1.2 }}>
          {sub}
        </div>
      )}
      <div data-audit-artwork="" style={{ display: "inline-flex", background: "#f3f4f6", padding: 4, borderRadius: 3 }}>
        {children}
      </div>
    </div>
  );
}

function GridThemes() {
  const themes = ["light", "dark", "warning"];
  const SCALE = 3.78 * 0.9; // crisp readable grid (~3.4 px/mm)
  return (
    <div style={{ padding: 20, background: "#f3f4f6", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ margin: "0 0 4px", fontSize: 18 }}>
        Babin Sticker Studio — Design Studio Proof Grid 1: All 14 Templates × 3 Themes
      </h1>
      <p style={{ margin: "0 0 14px", fontSize: 12, color: "#374151" }}>
        Baseline commit: origin/main f621d49 · Item: Sony FX3A Camera Kit (CAM-FX3-01, Camera, valid /products/ qr_url, S/N FX3-0048291) · codeOnSmallLabels=true · Scale 3.4 px/mm
      </p>
      <table style={{ borderCollapse: "separate", borderSpacing: 8 }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", fontSize: 12, color: "#111827" }}>Template</th>
            {themes.map((th) => (
              <th key={th} style={{ textAlign: "left", fontSize: 12, color: "#111827" }}>
                Theme: {th}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TEMPLATE_IDS.map((id) => {
            const t = TEMPLATES[id];
            return (
              <tr key={id}>
                <td style={{ verticalAlign: "top", fontSize: 11, fontWeight: 700, paddingRight: 8, whiteSpace: "nowrap" }}>
                  <div>{id} — {t.name}</div>
                  <div style={{ fontWeight: 400, color: "#4b5563" }}>{t.w}×{t.h} mm {t.shape || "rect"}</div>
                  {t.studioOnly && <div style={{ fontSize: 10, color: "#92400e" }}>studioOnly</div>}
                </td>
                {themes.map((th) => (
                  <td key={th} style={{ verticalAlign: "top" }}>
                    <Cell
                      label={\`\${id} · \${th}\`}
                      sub={\`\${t.w}×\${t.h}mm\`}
                      testId={\`themes:\${id}:\${th}\`}
                    >
                      <StickerRender
                        templateId={id}
                        item={STD_ITEM}
                        scale={SCALE}
                        theme={th}
                        codeType="qr"
                        settings={BASE_SETTINGS}
                      />
                    </Cell>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GridStress() {
  const cols = [
    { key: "short", label: "Short (FX3 / C-1)" },
    { key: "long", label: "Long name + hyphenated SKU" },
    { key: "unicode", label: "Unicode / Monitor" },
    { key: "contents", label: "Contents + Cable len + S/N" },
    { key: "barcode", label: "codeType=barcode" },
  ];
  const SCALE = 3.78 * 0.78;
  return (
    <div style={{ padding: 20, background: "#f3f4f6", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ margin: "0 0 4px", fontSize: 18 }}>
        Babin Sticker Studio — Design Studio Proof Grid 2: All 14 Templates × Stress Inputs &amp; Barcode Fallback
      </h1>
      <p style={{ margin: "0 0 14px", fontSize: 12, color: "#374151" }}>
        Baseline commit: origin/main f621d49 · theme=light · codeOnSmallLabels=true · Red dashed outline marks text nodes flagged by markShortenedText()
      </p>
      <table style={{ borderCollapse: "separate", borderSpacing: 6 }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", fontSize: 11 }}>Template</th>
            {cols.map((c) => (
              <th key={c.key} style={{ textAlign: "left", fontSize: 11 }}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TEMPLATE_IDS.map((id) => {
            const t = TEMPLATES[id];
            return (
              <tr key={id}>
                <td style={{ verticalAlign: "top", fontSize: 10, fontWeight: 700, whiteSpace: "nowrap", paddingRight: 6 }}>
                  {id}<br />
                  <span style={{ fontWeight: 400, color: "#4b5563" }}>{t.w}×{t.h}</span>
                </td>
                {cols.map((c) => (
                  <td key={c.key} style={{ verticalAlign: "top" }}>
                    <Cell
                      label={\`\${id} · \${c.key}\`}
                      testId={\`stress:\${id}:\${c.key}\`}
                    >
                      <StickerRender
                        templateId={id}
                        item={STRESS_ITEMS[c.key]}
                        scale={SCALE}
                        theme="light"
                        codeType={c.key === "barcode" ? "barcode" : "qr"}
                        settings={BASE_SETTINGS}
                      />
                    </Cell>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GridBugs() {
  const SCALE = 3.78;
  const categories = ["Camera", "Lens", "Lighting", "Grip", "Audio", "Wireless", "Battery / Power", "Monitor", "Accessories", "Other", "Cable", "Case", "Gimbal"];
  const customIds = [
    customTemplateId({ shape: "rect", w: 45, h: 25, radius: 0 }),
    customTemplateId({ shape: "rounded", w: 55, h: 30, radius: 2 }),
    customTemplateId({ shape: "circle", w: 50, h: 50, radius: 0 }),
    customTemplateId({ shape: "oval", w: 60, h: 35, radius: 0 }),
    customTemplateId({ shape: "rect", w: 45, h: 100, radius: 0 }),
  ];
  const brokenLogoSettings = { ...BASE_SETTINGS, customLogo: "data:image/png;base64,INVALID" };
  return (
    <div style={{ padding: 20, background: "#f3f4f6", fontFamily: "system-ui, sans-serif", display: "grid", gap: 20 }}>
      <div>
        <h1 style={{ margin: "0 0 4px", fontSize: 18 }}>
          Babin Sticker Studio — Design Studio Proof Grid 3: Bug Evidence, Badges (#93), Toggles, Custom &amp; LayoutArtwork
        </h1>
        <p style={{ margin: 0, fontSize: 12, color: "#374151" }}>
          Baseline commit: origin/main f621d49 · Scale 3.78 px/mm (100% physical CSS scale)
        </p>
      </div>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: 14 }}>1. Category Badges (TypeBadge) — Missing on SIDE_LOGO templates (QR auto) &amp; Monitor misclassified as Wireless</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {categories.map((cat) => (
            <Cell key={cat} label={\`t4 · \${cat}\`} sub={cat === "Monitor" ? "BUG: renders Wireless icon!" : undefined} testId={\`badge:t4:\${cat}\`}>
              <StickerRender
                templateId="t4"
                item={{ id: \`c-\${cat}\`, name: cat === "Monitor" ? "Desview Monitor" : \`\${cat} Sample\`, sku: "TEST-01", category: cat }}
                scale={SCALE * 0.72}
                theme="light"
                codeType="none"
                settings={BASE_SETTINGS}
              />
            </Cell>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {["t2x", "t2l", "t2m", "t3"].map((id) => (
            <Cell key={id} label={\`\${id} QR auto (NO badge!)\`} testId={\`nobadge:\${id}:qr\`}>
              <StickerRender templateId={id} item={STD_ITEM} scale={SCALE * 0.85} theme="light" codeType="qr" settings={BASE_SETTINGS} />
            </Cell>
          ))}
          {["t2x", "t2m", "t3"].map((id) => (
            <Cell key={\`\${id}-bar\`} label={\`\${id} barcode (badge shown)\`} testId={\`badge:\${id}:bar\`}>
              <StickerRender templateId={id} item={STD_ITEM} scale={SCALE * 0.85} theme="light" codeType="barcode" settings={BASE_SETTINGS} />
            </Cell>
          ))}
        </div>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: 14 }}>2. Ignored Designer Toggles: logoPlacement=hidden / header, qrConfig toggles &amp; qrOnLeft</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {["t3", "t2x", "t4", "t1", "t1l", "t2", "tsq", "tcr", "tov"].map((id) => (
            <Cell key={\`hid-\${id}\`} label={\`\${id} · logoPlacement=hidden\`} sub="BUG: logo still visible" testId={\`hidden:\${id}\`}>
              <StickerRender templateId={id} item={STD_ITEM} scale={SCALE * 0.8} theme="light" codeType="qr" logoPlacement="hidden" settings={BASE_SETTINGS} />
            </Cell>
          ))}
          <Cell label="t3 · logoPlacement=header" sub="BUG: identical to left" testId="header:t3">
            <StickerRender templateId="t3" item={STD_ITEM} scale={SCALE * 0.8} theme="light" codeType="qr" logoPlacement="header" settings={BASE_SETTINGS} />
          </Cell>
          <Cell label="t4 · logoPlacement=header" sub="BUG: identical to left" testId="header:t4">
            <StickerRender templateId="t4" item={STD_ITEM} scale={SCALE * 0.65} theme="light" codeType="barcode" logoPlacement="header" settings={BASE_SETTINGS} />
          </Cell>
          <Cell label="t3 · qrCfg all OFF + left" sub="showQr/Name/Sku/Brand=false" testId="qrcfg-off:t3">
            <StickerRender
              templateId="t3"
              item={STD_ITEM}
              scale={SCALE * 0.8}
              theme="light"
              codeType="qr"
              settings={BASE_SETTINGS}
              qrConfig={{ mode: "sku-only", errorCorrectionLevel: "M", sizePreset: "auto", placement: "left", showQr: false, showName: false, showSku: false, showBrand: false, showSerial: false, showWebsite: false }}
            />
          </Cell>
          <Cell label="t3 · qrCfg sizePreset=standard" sub="Suddenly flips layout + shows badge!" testId="qrcfg-std:t3">
            <StickerRender
              templateId="t3"
              item={STD_ITEM}
              scale={SCALE * 0.8}
              theme="light"
              codeType="qr"
              settings={BASE_SETTINGS}
              qrConfig={{ mode: "sku-only", errorCorrectionLevel: "M", sizePreset: "standard", placement: "left", showQr: true, showName: true, showSku: true, showBrand: true, showSerial: true, showWebsite: true }}
            />
          </Cell>
        </div>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: 14 }}>3. Custom Templates &amp; EC=H Round/Oval &amp; LayoutArtwork (warning white box!)</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-start" }}>
          {customIds.map((cid) => (
            <Cell key={cid} label={cid} testId={\`custom:\${cid}\`}>
              <StickerRender templateId={cid} item={STD_ITEM} scale={SCALE * 0.68} theme="warning" codeType="qr" settings={BASE_SETTINGS} showDielines />
            </Cell>
          ))}
          <Cell label="tcr · EC=H + long URL" testId="ec-h:tcr">
            <StickerRender templateId="tcr" item={STRESS_ITEMS.long} scale={SCALE} theme="light" codeType="qr" settings={BASE_SETTINGS} qrConfig={{ mode: "dual-purpose", errorCorrectionLevel: "H", sizePreset: "auto", placement: "right" }} />
          </Cell>
          <Cell label="tov · EC=H + long URL" testId="ec-h:tov">
            <StickerRender templateId="tov" item={STRESS_ITEMS.long} scale={SCALE} theme="light" codeType="qr" settings={BASE_SETTINGS} qrConfig={{ mode: "dual-purpose", errorCorrectionLevel: "H", sizePreset: "auto", placement: "right" }} />
          </Cell>
          <Cell label="LayoutArtwork · warning" sub="BUG: white logo box, no multiply" testId="artwork:warning">
            <LayoutArtwork elements={DEFAULT_LAYOUT_DRAFT} templateId="t3" item={STD_ITEM} scale={SCALE * 0.85} theme="warning" settings={BASE_SETTINGS} artworkOnly />
          </Cell>
          <Cell label="t4 · noCode + Accessories" sub="main f621d49 sideLogo baseline" testId="nocode:t4:acc">
            <StickerRender templateId="t4" item={{ ...STD_ITEM, category: "Accessories", name: "Cable Kit" }} scale={SCALE * 0.72} theme="light" codeType="none" settings={BASE_SETTINGS} />
          </Cell>
          <Cell label="t2l · noCode + Accessories" sub="45×25 tight top/side" testId="nocode:t2l:acc">
            <StickerRender templateId="t2l" item={{ ...STD_ITEM, category: "Accessories", name: "Cable Kit" }} scale={SCALE} theme="light" codeType="none" settings={BASE_SETTINGS} />
          </Cell>
        </div>
      </section>
    </div>
  );
}

const mode = new URLSearchParams(window.location.search).get("grid") || "themes";
const root = createRoot(document.getElementById("root"));
root.render(mode === "stress" ? <GridStress /> : mode === "bugs" ? <GridBugs /> : <GridThemes />);

window.__runAudit = async () => {
  await document.fonts?.ready;
  await new Promise((r) => setTimeout(r, 150));
  const cells = Array.from(document.querySelectorAll("[data-audit-cell]"));
  const report = cells.map((cell) => {
    const id = cell.getAttribute("data-audit-cell");
    const art = cell.querySelector("[data-audit-artwork]");
    const shortened = markShortenedText(art).map((x) => x.full);
    const frame = art.firstElementChild;
    const frameRect = frame ? frame.getBoundingClientRect() : null;
    const imgs = Array.from(art.querySelectorAll("img"));
    const logoInfo = imgs.map((img) => {
      const r = img.getBoundingClientRect();
      return { wPx: +r.width.toFixed(1), hPx: +r.height.toFixed(1), alt: img.alt, naturalW: img.naturalWidth, naturalH: img.naturalHeight };
    });
    const badges = Array.from(art.querySelectorAll('svg[viewBox="0 0 24 24"]')).map((s) => {
      const r = s.getBoundingClientRect();
      return { wPx: +r.width.toFixed(1), hPx: +r.height.toFixed(1) };
    });
    const qrs = Array.from(art.querySelectorAll('svg[aria-label="Scan QR"]')).map((s) => {
      const r = s.getBoundingClientRect();
      return { wPx: +r.width.toFixed(1), hPx: +r.height.toFixed(1) };
    });
    const bars = Array.from(art.querySelectorAll('svg[aria-label^="Barcode for"]')).map((s) => {
      const r = s.getBoundingClientRect();
      return { wPx: +r.width.toFixed(1), hPx: +r.height.toFixed(1) };
    });
    // Check if any visible child extends past frame bounds
    let outsideCount = 0;
    if (frameRect) {
      for (const el of art.querySelectorAll("img, svg")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.left < frameRect.left - 1 || r.right > frameRect.right + 1 || r.top < frameRect.top - 1 || r.bottom > frameRect.bottom + 1) {
          outsideCount++;
        }
      }
    }
    return {
      id,
      frameW: frameRect ? +frameRect.width.toFixed(1) : 0,
      frameH: frameRect ? +frameRect.height.toFixed(1) : 0,
      shortened,
      logoCount: logoInfo.length,
      logoInfo,
      badgeCount: badges.length,
      qrCount: qrs.length,
      qrInfo: qrs,
      barCount: bars.length,
      outsideCount,
    };
  });
  // Visually outline shortened text nodes lightly for the proof PNG (only when ?mark=1)
  if (new URLSearchParams(window.location.search).get("mark") === "1") {
    document.querySelectorAll('[data-shortened="true"]').forEach((el) => {
      el.style.outline = "1.5px dashed #dc2626";
      el.style.outlineOffset = "-1px";
    });
  }
  return report;
};
`;

fs.writeFileSync(entryFile, entryCode);

execFileSync(
  "node",
  [
    path.join(MAIN_WT, "node_modules/esbuild/bin/esbuild"),
    entryFile,
    "--bundle",
    "--format=iife",
    "--jsx=automatic",
    `--alias:react=${path.join(MAIN_WT, "node_modules/react")}`,
    `--alias:react-dom=${path.join(MAIN_WT, "node_modules/react-dom")}`,
    "--define:process.env.NODE_ENV='\"production\"'",
    `--outfile=${bundleJs}`,
  ],
  { stdio: "inherit" }
);

const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Studio Proof Grid</title>
<style>body{margin:0;background:#f3f4f6;}</style>
</head>
<body><div id="root"></div><script src="./_proof_bundle.js"></script></body>
</html>`;
fs.writeFileSync(htmlFile, html);

// Temporary static server on port 4412 (stopped in finally)
const mime = { ".html": "text/html", ".js": "application/javascript", ".png": "image/png", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const filePath = path.join(OUT_DIR, urlPath === "/" ? "_proof_harness.html" : urlPath);
  if (!filePath.startsWith(path.resolve(OUT_DIR)) || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(4412, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });
const domReport = {};

try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on("pageerror", (err) => console.error("PAGEERROR:", err.message, err.stack));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error("CONSOLE:", msg.text());
  });

  for (const job of [
    { grid: "themes", out: "proof-grid-themes-all-templates.png", mark: "0" },
    { grid: "stress", out: "proof-grid-stress-text-codes.png", mark: "1" },
    { grid: "bugs", out: "proof-grid-badges-bugs-custom.png", mark: "1" },
  ]) {
    await page.goto(`http://127.0.0.1:4412/?grid=${job.grid}&mark=${job.mark}`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-audit-cell]", { timeout: 5000 }).catch(() => {});
    const report = await page.evaluate(() => window.__runAudit());
    domReport[job.grid] = report;
    await page.screenshot({ path: path.join(OUT_DIR, job.out), fullPage: true });
    console.log(`Saved ${job.out} (${report.length} cells, ${report.filter((c) => c.shortened.length > 0).length} cells with shortened text)`);
  }

  // Also capture live Designer view from http://127.0.0.1:4400/ in a clean isolated context (read-only)
  const appCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const appPage = await appCtx.newPage();
  try {
    await appPage.goto("http://127.0.0.1:4400/", { waitUntil: "networkidle", timeout: 15000 });
    await appPage.locator("nav").getByRole("button", { name: /^Designer/ }).first().click();
    await appPage.waitForSelector('[data-testid="designer-workspace"]', { timeout: 10000 });
    await appPage.waitForTimeout(600);
    await appPage.screenshot({ path: path.join(OUT_DIR, "proof-live-designer-main.png"), fullPage: false });
    const shortenedText = await appPage.locator('[data-testid="shortened-report"]').textContent();
    const qrPayload = await appPage.locator('[data-testid="qr-encoded-payload"]').textContent();
    const qrWarn = await appPage.locator('[data-testid="qr-unverified-resolver-alert"]').textContent().catch(() => null);
    domReport.liveDesigner = { shortenedText, qrPayload, qrWarn };
    console.log("Saved proof-live-designer-main.png", domReport.liveDesigner);
  } catch (e) {
    console.warn("Live app capture skipped:", e.message);
    domReport.liveDesigner = { error: e.message };
  }
  await appCtx.close();
  await context.close();
} finally {
  await browser.close();
  server.close();
}

fs.writeFileSync(path.join(OUT_DIR, "dom_audit.json"), JSON.stringify(domReport, null, 2));
console.log("Wrote dom_audit.json");
