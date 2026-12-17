// Shared harness for the QR/print audit (run 2). Drives the BUILT app, captures the real print document
// (the HTML the app hands to window.open().document.write), then measures and decodes it independently.
const NM = "C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules/";
const { chromium } = require(NM + "playwright");
const jsQR = require(NM + "jsqr");
const { PNG } = require(NM + "pngjs");
const ZX = require(NM + "@zxing/library");
const fs = require("fs");
const path = require("path");

const OUT = __dirname;
const EXE = "C:/Users/use/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
const PX_PER_MM = 96 / 25.4;

async function launch() {
  return chromium.launch({ executablePath: EXE });
}

const DEFAULT_SETTINGS = {
  brand: "Babin Rentals",
  phone: "9712052571",
  website: "babinrentals.com",
  propertyText: "PROPERTY OF BABIN RENTALS",
  customLogo: null,
  defaultTheme: "light",
  defaultCodeType: "qr",
  logoPlacement: "left",
  codeOnSmallLabels: false,
  fontScale: "standard",
  showPhone: true,
  showCategoryBadge: true,
  showCutMarks: false,
  paperSize: "A4",
  showIfFound: true,
  cutterBleedMm: 1,
  cutterGapMm: 2,
  qrBaseUrl: "https://babinrentals.com",
  qrRoutePrefix: "/e/",
  qrResolverStatus: "unverified",
};

// Opens the app on the Print page with seeded storage. window.open is replaced by a recorder so the
// print document is captured and nothing is printed. No network beyond the local server is allowed.
async function openApp(browser, { port = 4400, queue = [], items = null, settings = null, extra = {}, blockPopup = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  await context.route("**/*", (route) => {
    const u = route.request().url();
    if (u.startsWith(`http://127.0.0.1:${port}/`) || u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
    return route.abort();
  });
  const seed = {
    babin_sticker_queue: JSON.stringify(queue),
    babin_sticker_page: JSON.stringify("print"),
    ...(items ? { babin_sticker_items: JSON.stringify(items) } : {}),
    ...(settings ? { babin_sticker_settings: JSON.stringify({ ...DEFAULT_SETTINGS, ...settings }) } : {}),
    ...extra,
  };
  await context.addInitScript(
    ({ seed, blockPopup }) => {
      if (!sessionStorage.getItem("__seeded")) {
        for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
        sessionStorage.setItem("__seeded", "1");
      }
      window.__printDocs = [];
      window.__openCalls = 0;
      window.open = () => {
        window.__openCalls++;
        if (blockPopup) return null;
        const w = {
          closed: false,
          close() {
            this.closed = true;
          },
          focus() {},
          document: {
            title: "",
            body: {},
            open() {},
            write(h) {
              window.__printDocs.push(h);
            },
            close() {},
          },
        };
        return w;
      };
    },
    { seed, blockPopup }
  );
  const page = await context.newPage();
  const consoleMsgs = [];
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type())) consoleMsgs.push(`${m.type()}: ${m.text()}`.slice(0, 300));
  });
  page.on("pageerror", (e) => consoleMsgs.push("pageerror: " + String(e).slice(0, 300)));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('[data-testid="print-workspace"]', { timeout: 20000 });
  await page.waitForTimeout(700);
  return { context, page, consoleMsgs };
}

async function status(page) {
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      button: q('[data-testid="primary-print-button"]')?.textContent?.trim(),
      disabled: q('[data-testid="primary-print-button"]')?.disabled,
      reason: q('[data-testid="print-block-reason"]')?.textContent?.trim() || null,
      jobStatus: q("#print-status-title")?.closest("section")?.innerText?.slice(0, 1500) || null,
      rows: document.querySelectorAll('[data-testid="print-queue-row"]').length,
      queueTitle: q("#print-queue-title")?.textContent?.trim(),
    };
  });
}

// Clicks Print and returns the captured print document (or null).
async function capturePrint(page) {
  const before = await page.evaluate(() => window.__printDocs.length);
  await page.click('[data-testid="primary-print-button"]');
  await page.waitForFunction((n) => window.__printDocs.length > n, before, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  return page.evaluate((n) => window.__printDocs[n] || null, before);
}

function lumOf(png, x, y) {
  const i = (png.width * y + x) * 4;
  return 0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2];
}

function decodeQrPng(buf) {
  const png = PNG.sync.read(buf);
  const found = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), png.width, png.height);
  return found ? found.data : null;
}

function decodeBarcodePng(buf) {
  const png = PNG.sync.read(buf);
  const lum = new Uint8ClampedArray(png.width * png.height);
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) lum[y * png.width + x] = lumOf(png, x, y);
  const reader = new ZX.MultiFormatReader();
  const hints = new Map();
  hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS, [
    ZX.BarcodeFormat.CODE_128,
    ZX.BarcodeFormat.CODE_39,
    ZX.BarcodeFormat.EAN_13,
    ZX.BarcodeFormat.ITF,
    ZX.BarcodeFormat.CODABAR,
    ZX.BarcodeFormat.CODE_93,
  ]);
  hints.set(ZX.DecodeHintType.TRY_HARDER, true);
  reader.setHints(hints);
  try {
    const r = reader.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.RGBLuminanceSource(lum, png.width, png.height))));
    return { text: r.getText(), format: ZX.BarcodeFormat[r.getBarcodeFormat()] };
  } catch (e) {
    return null;
  }
}

// Measures the white run (in px) on each side of a dark bounding box inside a PNG: the narrowest white
// band between the code's outermost dark pixels and the first non-white pixel beyond them.
function quietPx(buf, box) {
  const png = PNG.sync.read(buf);
  const white = (x, y) => x >= 0 && y >= 0 && x < png.width && y < png.height && lumOf(png, x, y) >= 235;
  const { x0, y0, x1, y1 } = box; // inclusive dark bbox, px
  const run = (startX, startY, dx, dy) => {
    let n = 0;
    let x = startX + dx;
    let y = startY + dy;
    while (white(x, y)) {
      n++;
      x += dx;
      y += dy;
    }
    return n;
  };
  const sides = { left: Infinity, right: Infinity, top: Infinity, bottom: Infinity };
  for (let y = y0; y <= y1; y++) {
    sides.left = Math.min(sides.left, run(x0, y, -1, 0));
    sides.right = Math.min(sides.right, run(x1, y, 1, 0));
  }
  for (let x = x0; x <= x1; x++) {
    sides.top = Math.min(sides.top, run(x, y0, 0, -1));
    sides.bottom = Math.min(sides.bottom, run(x, y1, 0, 1));
  }
  return sides;
}

// Loads a captured print document in a clean page (window.print stubbed) and measures everything.
// shotScale: device pixels per CSS px for decode screenshots.
async function analyzeDoc(browser, html, { name, shotScale = 8, media = "print", savePdf = true, saveShots = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: shotScale });
  await context.route("**/*", (route) => (route.request().url().startsWith("data:") || route.request().url().startsWith("about:") ? route.continue() : route.abort()));
  await context.addInitScript(() => {
    window.__printCalls = 0;
    window.print = () => {
      window.__printCalls++;
    };
    window.close = () => {};
  });
  const page = await context.newPage();
  const externalRequests = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("data:") && !r.url().startsWith("about:")) externalRequests.push(r.url().slice(0, 120));
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.emulateMedia({ media });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const dom = await page.evaluate((PX) => {
    const mm = (px) => px / PX;
    const r4 = (n) => Math.round(n * 10000) / 10000;
    const css = [...document.querySelectorAll("style")].map((s) => s.textContent).join("\n");
    const pageRules = css.match(/@page[^{]*\{[^}]*\}/g) || [];
    const fontFaces = (css.match(/@font-face\s*\{[^}]*\}/g) || []).map((f) => ({
      family: (f.match(/font-family:\s*([^;]+);/) || [])[1],
      dataUrl: /src:\s*url\(["']?data:/.test(f),
      remote: /url\(["']?https?:/.test(f),
      bytes: f.length,
    }));
    const transformsOnPages = [];
    const sheets = [...document.querySelectorAll(".page-sheet, .roll-label")].map((sheet, si) => {
      const sr = sheet.getBoundingClientRect();
      const cs = getComputedStyle(sheet);
      if (cs.transform !== "none" || cs.zoom !== "1") transformsOnPages.push({ si, transform: cs.transform, zoom: cs.zoom });
      const isRoll = sheet.classList.contains("roll-label");
      const labelEls = isRoll && !sheet.querySelector("[data-sku]") ? [sheet] : [...sheet.querySelectorAll("[data-sku]")];
      const labels = labelEls.map((el, li) => {
        // The artwork frame: for sheets the [data-sku] wrapper; for single roll labels the first child of the roll page.
        const frame = isRoll && el === sheet ? sheet.firstElementChild : el;
        const fr = frame.getBoundingClientRect();
        const inner = el === sheet ? frame : el.querySelector(":scope > div > div") || el;
        const ir = inner.getBoundingClientRect();
        const rotated = /rotate/.test(el.querySelector(":scope > div")?.style?.transform || "");
        const qrSvgs = [...frame.querySelectorAll('svg[aria-label="Scan QR"]')];
        const barSvgs = [...frame.querySelectorAll('svg[aria-label^="Barcode"]')];
        const qr = qrSvgs.map((svg) => {
          const b = svg.getBoundingClientRect();
          const vb = svg.viewBox.baseVal;
          const d = svg.querySelector("path")?.getAttribute("d") || "";
          const xs = [],
            ys = [];
          for (const m of d.matchAll(/M(\d+),(\d+)h1v1h-1z/g)) {
            xs.push(+m[1]);
            ys.push(+m[2]);
          }
          const minX = Math.min(...xs),
            maxX = Math.max(...xs),
            minY = Math.min(...ys),
            maxY = Math.max(...ys);
          const box = svg.parentElement.getBoundingClientRect();
          return {
            svgWmm: r4(mm(b.width)),
            svgHmm: r4(mm(b.height)),
            viewBox: vb.width,
            modules: maxX - minX + 1,
            modulesY: maxY - minY + 1,
            marginModules: minX,
            moduleMmX: r4(mm(b.width) / vb.width),
            moduleMmY: r4(mm(b.height) / vb.height),
            boxWmm: r4(mm(box.width)),
            boxHmm: r4(mm(box.height)),
            boxBg: getComputedStyle(svg.parentElement).backgroundColor,
            boxBorder: getComputedStyle(svg.parentElement).borderTopWidth,
            fill: svg.querySelector("path")?.getAttribute("fill"),
            quietDom: (() => {
              const par = svg.parentElement, pcs = getComputedStyle(par);
              const boxed = pcs.backgroundColor === "rgb(255, 255, 255)" && (parseFloat(pcs.paddingLeft) > 0 || parseFloat(pcs.borderLeftWidth) > 0);
              const modPx = b.width / vb.width;
              let L, R, T, B;
              if (boxed) {
                const bw = parseFloat(pcs.borderLeftWidth) || 0;
                L = b.left - box.left - bw; R = box.right - b.right - bw; T = b.top - box.top - bw; B = box.bottom - b.bottom - bw;
              } else {
                // unboxed: white runs to the neighbouring element or the label edge (inside its outline)
                const host = par.parentElement; const hr = host.getBoundingClientRect(); const hcs = getComputedStyle(host);
                const prev = par.previousElementSibling, next = par.nextElementSibling;
                L = b.left - (prev ? prev.getBoundingClientRect().right : hr.left + (parseFloat(hcs.borderLeftWidth) || 0));
                R = (next ? next.getBoundingClientRect().left : hr.right - (parseFloat(hcs.borderRightWidth) || 0)) - b.right;
                T = b.top - hr.top - (parseFloat(hcs.borderTopWidth) || 0); B = hr.bottom - b.bottom - (parseFloat(hcs.borderBottomWidth) || 0);
              }
              const f = (v) => Math.round((v / modPx + minX) * 100) / 100;
              return { boxed, left: f(L), right: f(R), top: f(T), bottom: f(B), labelBg: getComputedStyle(par.closest("[data-sku]")?.querySelector(":scope > div > div") || par.parentElement).backgroundColor };
            })(),
            // dark bbox relative to the frame, in CSS px
            dark: {
              x0: b.left - fr.left + (minX * b.width) / vb.width,
              y0: b.top - fr.top + (minY * b.height) / vb.height,
              x1: b.left - fr.left + ((maxX + 1) * b.width) / vb.width,
              y1: b.top - fr.top + ((maxY + 1) * b.height) / vb.height,
            },
          };
        });
        const bars = barSvgs.map((svg) => {
          const b = svg.getBoundingClientRect();
          const vbw = svg.viewBox.baseVal.width || parseFloat(svg.getAttribute("width"));
          const rects = [...svg.querySelectorAll("g rect")].map((r) => ({ x: +r.getAttribute("x"), w: +r.getAttribute("width") }));
          const minW = Math.min(...rects.map((r) => r.w));
          const tx = +(svg.querySelector("g")?.getAttribute("transform")?.match(/translate\(([\d.]+)/)?.[1] || 0);
          const lastEnd = Math.max(...rects.map((r) => r.x + r.w));
          const unitMm = mm(b.width) / vbw;
          return {
            aria: svg.getAttribute("aria-label"),
            svgWmm: r4(mm(b.width)),
            svgHmm: r4(mm(b.height)),
            viewBoxW: vbw,
            narrowBarUnits: minW,
            narrowBarMm: r4(minW * unitMm),
            quietLeftMm: r4(tx * unitMm),
            quietRightMm: r4((vbw - tx - lastEnd) * unitMm),
            quietLeftModules: r4(tx / minW),
            humanReadable: !!svg.querySelector("text"),
          };
        });
        const imgs = [...frame.querySelectorAll("img")].map((im) => ({
          data: im.src.startsWith("data:"),
          ok: im.complete && im.naturalWidth > 0,
          wmm: r4(mm(im.getBoundingClientRect().width)),
        }));
        const badge = frame.querySelectorAll("svg:not([role=img])").length;
        const dashed = [...frame.querySelectorAll("*")].filter((n) => /dashed/.test(n.style?.border || "") || /dashed/.test(n.style?.borderLeft || "")).length;
        return {
          si,
          li,
          sku: el.getAttribute("data-sku"),
          templateId: el.getAttribute("data-template-id"),
          theme: el.getAttribute("data-theme"),
          xMm: r4(mm(fr.left - sr.left)),
          yMm: r4(mm(fr.top - sr.top)),
          wMm: r4(mm(fr.width)),
          hMm: r4(mm(fr.height)),
          innerWmm: r4(mm(ir.width)),
          innerHmm: r4(mm(ir.height)),
          rotated,
          text: frame.innerText.replace(/\s+/g, " ").trim().slice(0, 200),
          fontFamily: getComputedStyle([...frame.querySelectorAll("div")].find((n) => n.style.fontFamily) || frame).fontFamily.slice(0, 80),
          qr,
          bars,
          imgs,
          badge,
          dashed,
          outline: (frame.querySelector(":scope > div > div > div") || frame).style?.border || "",
        };
      });
      return { si, cls: sheet.className, wMm: r4(mm(sr.width)), hMm: r4(mm(sr.height)), pageName: sheet.style.page || null, overflow: cs.overflow, labels };
    });
    const fontsLoaded = [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`);
    return { pageRules, fontFaces, sheets, transformsOnPages, fontsLoaded, printCalls: window.__printCalls, bodyScripts: document.scripts.length };
  }, PX_PER_MM);

  // Decode every QR / barcode from pixels of the rendered print document.
  const sheetHandles = await page.$$(".page-sheet, .roll-label");
  for (const sheet of dom.sheets) {
    const sh = sheetHandles[sheet.si];
    const labelHandles = sheet.labels.length === 1 && sheet.cls.includes("roll-label") && !(await sh.$("[data-sku]")) ? [await sh.evaluateHandle((n) => n.firstElementChild)] : await sh.$$("[data-sku]");
    for (const label of sheet.labels) {
      const h = labelHandles[label.li];
      if (!label.qr.length && !label.bars.length) continue;
      await h.scrollIntoViewIfNeeded().catch(() => {});
      const buf = await h.screenshot({ type: "png" });
      if (saveShots) fs.writeFileSync(path.join(OUT, `${name}-s${sheet.si}-l${label.li}-${String(label.templateId)}.png`), buf);
      for (const q of label.qr) {
        q.decoded = decodeQrPng(buf);
        q.quietModules = { left: q.quietDom.left, right: q.quietDom.right, top: q.quietDom.top, bottom: q.quietDom.bottom };
        q.quietMin = Math.min(...Object.values(q.quietModules));
        delete q.dark;
      }
      for (const b of label.bars) {
        const d = decodeBarcodePng(buf);
        b.decoded = d?.text ?? null;
        b.format = d?.format ?? null;
      }
    }
  }

  let pdf = null;
  if (savePdf) {
    const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const file = path.join(OUT, `${name}.pdf`);
    fs.writeFileSync(file, bytes);
    const txt = bytes.toString("latin1");
    const boxes = [...txt.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((m) => ({
      wMm: Math.round(((+m[3] - +m[1]) / 72) * 25.4 * 1000) / 1000,
      hMm: Math.round(((+m[4] - +m[2]) / 72) * 25.4 * 1000) / 1000,
    }));
    const pageCount = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
    const fonts = [...new Set([...txt.matchAll(/\/BaseFont\s*\/([A-Za-z0-9+_-]+)/g)].map((m) => m[1]))];
    const fontFiles = (txt.match(/\/FontFile[23]?/g) || []).length;
    const images = (txt.match(/\/Subtype\s*\/Image/g) || []).length;
    pdf = { file: path.basename(file), bytes: bytes.length, pageCount, boxes, fonts, fontFiles, images };
  }
  await context.close();
  return { ...dom, pdf, externalRequests };
}

module.exports = { launch, openApp, status, capturePrint, analyzeDoc, decodeQrPng, decodeBarcodePng, OUT, PX_PER_MM, DEFAULT_SETTINGS, NM };
