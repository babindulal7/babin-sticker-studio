// FX-5: every code in a planned print job is printed at its real size and printer resolution, read by
// independent open-source scanners (jsQR and ZXing, dev only), and compared with what the job's manifest says each
// label holds. No printer or hardware is needed. See tests/helpers/printScan.js for how the printer and
// the scanner are simulated.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { PlacedSticker } from "../src/components/print/PlacedSticker.jsx";
import { QrCodeSvg } from "../src/components/sticker/QrCodeSvg.jsx";
import { barcodeOptions, barcodeValue } from "../src/components/sticker/BarcodeSvg.jsx";
import { DEFAULT_SETTINGS, TEMPLATES, labelQrContent } from "../src/config/tokens.js";
import { labelBarcodeGeometry, labelCodeType, labelQrGeometry } from "../src/utils/codeGeometry.js";
import { normalizeQrDesignConfig, resolveQrPayload } from "../src/utils/qrIdentity.js";
import { normalizeScan } from "../src/utils/scanSession.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { presetMediaProfiles } from "../src/utils/mediaProfiles.js";
import { fakeSvgDocument } from "./helpers/fakeSvgDocument.js";
import {
  PAPER_LUMINANCE,
  ROLL_DPI,
  SHEET_DPI,
  printAndScanBarcode,
  printAndScanQr,
  scanBitmap,
  printBitmap,
} from "./helpers/printScan.js";

const K = 3.7795; // px per mm, as the print sheet draws labels
const fixedNow = new Date("2026-12-15T10:00:00Z");
const SETTINGS = { ...DEFAULT_SETTINGS, codeOnSmallLabels: true };

const item = (sku, name, category = "Camera") => ({ id: `id-${sku}`, sku, name, category });
const line = (it, templateId, qty, options) => ({
  item: it,
  templateId,
  qty,
  sequenceConfig: { enabled: qty > 1 },
  options: { codeType: "qr", theme: "light", ...options },
});

const QR_SVG = /<svg[^>]*aria-label="Scan QR"[^>]*>[\s\S]*?<\/svg>/;

/** What the label prints, and what a scan of it must read, worked out the way the job planner does. */
function expectedCode(entry, settings) {
  const hasContents = String(entry.item?.contents || "").trim().length > 0;
  const placement =
    entry.options?.logoPlacement && entry.options.logoPlacement !== "auto"
      ? entry.options.logoPlacement
      : settings?.logoPlacement;
  const code = labelCodeType({
    templateId: entry.templateId,
    requested: entry.options?.codeType,
    settings,
    sku: entry.sku,
    hasContents,
    logoHidden: placement === "hidden",
  });
  if (code === "barcode")
    return { code, text: barcodeValue(entry.sku), hasContents, logoHidden: placement === "hidden" };
  if (code !== "qr") return { code };
  const qrConfig = normalizeQrDesignConfig(entry.options?.qrConfig);
  const renderedItem = { ...entry.item, sku: entry.sku };
  const text = qrConfig
    ? resolveQrPayload({ item: renderedItem, templateId: entry.templateId, settings, qrConfig })
    : labelQrContent(renderedItem, entry.templateId, { website: settings?.website });
  return { code, text, hasContents };
}

/**
 * Prints and scans every label of a planned job. Returns one row per placed label:
 * { sku, templateId, theme, code, expected, scanned }.
 */
function scanJob(plan, settings, dpi) {
  const rows = [];
  for (const page of plan.pages) {
    for (const placed of page.items) {
      const entry = placed.entry;
      const theme = entry.options?.theme || "light";
      const want = expectedCode(entry, settings);
      const row = { sku: entry.sku, templateId: placed.t.id, theme, code: want.code, expected: want.text ?? null };
      // The label as the print sheet draws it.
      const markup = renderToStaticMarkup(
        React.createElement(PlacedSticker, {
          placed,
          k: K,
          entry,
          theme,
          codeType: entry.options?.codeType || "qr",
          logoPlacement: entry.options?.logoPlacement || settings?.logoPlacement || "left",
          fontScale: entry.options?.fontScale || settings?.fontScale || "standard",
          showCutMarks: false,
          outline: true,
          settings,
        })
      );
      row.markupSku = markup.match(/data-sku="([^"]*)"/)?.[1] ?? null;
      const qrSvg = markup.match(QR_SVG)?.[0] ?? null;
      if (want.code === "qr") {
        const geometry = labelQrGeometry(placed.t.id, want.text, { theme, hasContents: want.hasContents });
        const quietTotal = geometry.quietMm ?? geometry.quietModules * geometry.moduleMm;
        const quietMm = Math.max(0, quietTotal - geometry.marginModules * geometry.moduleMm);
        row.scanned = qrSvg
          ? printAndScanQr(qrSvg, { moduleMm: geometry.moduleMm, dpi, quietMm, paper: PAPER_LUMINANCE[theme] })
          : null;
      } else if (want.code === "barcode") {
        // BarcodeSvg draws its bars after mounting, so draw them here with the same options and value.
        expect(qrSvg).toBeNull();
        const bar = labelBarcodeGeometry(placed.t.id, entry.sku, {
          hasContents: want.hasContents,
          logoHidden: want.logoHidden,
        });
        const { doc, svg, serialize } = fakeSvgDocument();
        JsBarcode(svg, barcodeValue(entry.sku), { ...barcodeOptions({ width: 1, height: 24 }), xmlDocument: doc });
        row.scanned = printAndScanBarcode(serialize(svg), {
          unitMm: bar.barMm,
          heightMm: 4,
          dpi,
          paper: PAPER_LUMINANCE[theme],
        });
      } else {
        expect(qrSvg).toBeNull();
        row.scanned = null;
      }
      rows.push(row);
    }
  }
  return rows;
}

/** Problems found when the scans are held against the plan's manifest. Empty when everything matches. */
function compareWithManifest(plan, rows) {
  const problems = [];
  const placements = plan.manifest.pages.flatMap((p) => p.placements);
  if (placements.length !== rows.length)
    problems.push(`manifest lists ${placements.length} labels, ${rows.length} were printed`);
  placements.forEach((placement, i) => {
    const row = rows[i];
    if (!row) return;
    if (row.sku !== placement.sku || row.markupSku !== placement.sku)
      problems.push(`label ${i + 1}: printed ${row.markupSku} where the manifest says ${placement.sku}`);
    if (row.code === "qr" || row.code === "barcode") {
      if (!row.scanned) problems.push(`label ${i + 1} (${placement.sku}): ${row.code} did not scan`);
      else if (row.scanned.text !== row.expected)
        problems.push(`label ${i + 1}: scanned "${row.scanned.text}", expected "${row.expected}"`);
      else if (normalizeScan(row.scanned.text) !== placement.sku)
        problems.push(`label ${i + 1}: scan "${row.scanned.text}" does not lead back to ${placement.sku}`);
    }
  });
  // Count what scanned per SKU and size, and hold it against the manifest's expected counts.
  const counted = new Map();
  rows
    .filter((r) => r.scanned)
    .forEach((r) => {
      const key = `${normalizeScan(r.scanned.text)}|${r.templateId}`;
      counted.set(key, (counted.get(key) || 0) + 1);
    });
  const withCodes = new Set(
    rows.filter((r) => r.code === "qr" || r.code === "barcode").map((r) => `${r.sku}|${r.templateId}`)
  );
  for (const row of plan.manifest.expected) {
    const key = `${row.sku}|${row.templateId}`;
    if (!withCodes.has(key)) continue;
    if ((counted.get(key) || 0) !== row.count)
      problems.push(`${row.sku} on ${row.templateId}: scanned ${counted.get(key) || 0}, manifest expects ${row.count}`);
  }
  return problems;
}

const fx3 = item("CAM-FX3-01", "Sony FX3");
const lens = item("LNS-SIG-2470-01", "Sigma 24-70", "Lens");
const cable = item("CAB-DTAP-USBC-02", "D-Tap to USB-C", "Cable");
const monitor = item("MON-ATOMOS-NINJA-V-PLUS1", "Atomos Ninja V+", "Monitor");
const light = item("aud-rode-ntg5_03", "Rode NTG5", "Audio");
const kit = item("GRP-10-10-SKM-KIT", "Grip kit", "Grip");

const MIXED_QUEUE = [
  line(fx3, "t3", 2, { theme: "light" }),
  line(lens, "t2x", 2, { theme: "dark" }),
  line(cable, "t4", 1, { theme: "warning" }),
  line(monitor, "t4", 1, { theme: "dark" }),
  line(light, "t2m", 1, { theme: "light" }),
  line(kit, "t3", 1, { theme: "warning", codeType: "barcode" }),
  line(item("BR0123", "Battery"), "t4", 2, { theme: "light", codeType: "barcode" }),
  line(item("KIT_001", "Case"), "t2", 1, { theme: "dark", codeType: "barcode" }),
];

describe("the scanner and the simulated printer", () => {
  it("reads a QR the qrcode package drew, at the size it prints", () => {
    const svg = renderToStaticMarkup(React.createElement(QrCodeSvg, { value: "CAM-FX3-01", size: 60, margin: 0 }));
    const out = printAndScanQr(svg, { moduleMm: 0.5, dpi: ROLL_DPI, quietMm: 2 });
    expect(out?.text).toBe("CAM-FX3-01");
  });

  it("does not read a damaged QR", () => {
    const svg = renderToStaticMarkup(React.createElement(QrCodeSvg, { value: "CAM-FX3-01", size: 60, margin: 0 }));
    // Remove the top-left finder pattern: no scanner can find the code any more.
    const damaged = svg.replace(/M[0-6],[0-6]h1v1h-1z ?/g, "");
    expect(printAndScanQr(damaged, { moduleMm: 0.5, dpi: ROLL_DPI, quietMm: 2 })).toBeNull();
  });

  it("does not read a QR with no quiet zone on black paper", () => {
    const qr = QRCode.create("CAM-FX3-01", { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const bitmap = printBitmap({
      wMm: n * 0.5,
      hMm: n * 0.5,
      isDark: (x, y) => qr.modules.get(Math.floor(y / 0.5), Math.floor(x / 0.5)) === 1,
      dpi: ROLL_DPI,
      quietMm: 0,
      paper: 0,
    });
    expect(scanBitmap(bitmap, "QR_CODE")).toBeNull();
  });

  it("reads a Code 128 barcode drawn with the label's options", () => {
    const { doc, svg, serialize } = fakeSvgDocument();
    JsBarcode(svg, "CAM-FX3-01", { ...barcodeOptions({ width: 1, height: 24 }), xmlDocument: doc });
    const out = printAndScanBarcode(serialize(svg), { unitMm: 0.27, heightMm: 4, dpi: ROLL_DPI });
    expect(out?.text).toBe("CAM-FX3-01");
  });

  it("catches a label whose code holds another SKU", () => {
    const plan = planJob([line(fx3, "t3", 1)], { now: fixedNow, settings: SETTINGS, items: [fx3] });
    const rows = scanJob(plan, SETTINGS, SHEET_DPI);
    rows[0].scanned = { text: labelQrContent(lens, "t3", { website: SETTINGS.website }), format: "QR_CODE" };
    expect(compareWithManifest(plan, rows).join("\n")).toMatch(/expected/);
  });
});

describe("FX-5: every code in a print job scans back to what its manifest says", () => {
  for (const [paperSize, dpi] of [
    ["A4", SHEET_DPI],
    ["Roll", ROLL_DPI],
  ]) {
    it(`${paperSize} job at ${dpi} dpi: QR and barcodes on white, black and yellow labels`, { timeout: 60000 }, () => {
      const items = MIXED_QUEUE.map((l) => l.item);
      const plan = planJob(MIXED_QUEUE, { paperSize, now: fixedNow, settings: SETTINGS, items });
      expect(plan.errors).toEqual([]);
      const rows = scanJob(plan, SETTINGS, dpi);
      // The queue really covers both code types and all three label colours.
      expect(new Set(rows.map((r) => r.code))).toEqual(new Set(["qr", "barcode"]));
      expect(new Set(rows.filter((r) => r.code === "qr").map((r) => r.theme))).toEqual(
        new Set(["light", "dark", "warning"])
      );
      expect(new Set(rows.filter((r) => r.code === "barcode").map((r) => r.theme))).toEqual(
        new Set(["light", "dark", "warning"])
      );
      expect(compareWithManifest(plan, rows)).toEqual([]);
      expect(rows.every((r) => r.scanned)).toBe(true);
    });
  }

  it("numbered copies each scan to their own number", () => {
    const plan = planJob([line(fx3, "t2x", 5, { theme: "warning" })], {
      now: fixedNow,
      settings: SETTINGS,
      items: [fx3],
    });
    const rows = scanJob(plan, SETTINGS, SHEET_DPI);
    expect(rows.map((r) => normalizeScan(r.scanned.text))).toEqual(
      plan.manifest.pages.flatMap((p) => p.placements.map((x) => x.sku))
    );
    expect(new Set(rows.map((r) => r.scanned.text)).size).toBe(5);
    expect(compareWithManifest(plan, rows)).toEqual([]);
  });

  it("product-link QR codes scan to the saved product page with the SKU", () => {
    const camera = { ...item("CAM-A7S3-01", "Sony A7S III"), qr_url: "https://babinrentals.com/products/sony-a7s-iii" };
    const queue = ["light", "dark", "warning"].map((theme) =>
      line(camera, "t3", 1, { theme, qrConfig: { mode: "dual-purpose" } })
    );
    const plan = planJob(queue, { paperSize: "Roll", now: fixedNow, settings: SETTINGS, items: [camera] });
    const rows = scanJob(plan, SETTINGS, ROLL_DPI);
    for (const row of rows) {
      expect(row.scanned?.text).toBe("https://babinrentals.com/products/sony-a7s-iii?sku=CAM-A7S3-01");
    }
    expect(compareWithManifest(plan, rows)).toEqual([]);
  });

  it("labels side by side on a die-cut roll each scan to their own number (ST-R03)", { timeout: 60000 }, () => {
    const media = {
      ...presetMediaProfiles().find((p) => p.id === "media-thermal-62x29-die-cut"),
      id: "media-two-across",
      rollWidthMm: 51,
      labelLengthMm: 25,
      lanes: 2,
      laneGapMm: 2,
    };
    const queue = ["light", "dark", "warning"].map((theme) =>
      line(item(`CBL-HDMI-${theme[0].toUpperCase()}01`, "HDMI cable", "Cable"), "t2x", 3, { theme })
    );
    const plan = planJob(queue, {
      paperSize: "Roll",
      media,
      now: fixedNow,
      settings: SETTINGS,
      items: queue.map((l) => l.item),
    });
    expect(plan.errors).toEqual([]);
    expect(plan.pages).toHaveLength(5);
    const rows = scanJob(plan, SETTINGS, ROLL_DPI);
    expect(rows).toHaveLength(9);
    expect(compareWithManifest(plan, rows)).toEqual([]);
    expect(new Set(rows.map((r) => r.scanned.text)).size).toBe(9);
  });

  it("three labels across a 38 x 19 mm roll each scan to their own number (ST-R03)", { timeout: 60000 }, () => {
    const media = {
      ...presetMediaProfiles().find((p) => p.id === "media-thermal-62x29-die-cut"),
      id: "media-three-across",
      rollWidthMm: 38,
      labelLengthMm: 19,
      lanes: 3,
      laneGapMm: 2,
    };
    const queue = ["light", "dark", "warning"].map((theme) =>
      line(item(`ADP-VMNT-${theme[0].toUpperCase()}01`, "V-mount plate", "Power"), "t2", 4, { theme })
    );
    const plan = planJob(queue, {
      paperSize: "Roll",
      media,
      now: fixedNow,
      settings: SETTINGS,
      items: queue.map((l) => l.item),
    });
    expect(plan.errors).toEqual([]);
    expect(plan.pages).toHaveLength(4);
    const rows = scanJob(plan, SETTINGS, ROLL_DPI);
    expect(rows).toHaveLength(12);
    expect(compareWithManifest(plan, rows)).toEqual([]);
    expect(new Set(rows.map((r) => r.scanned?.text)).size).toBe(12);
  });

  it("120 numbered labels in every QR size and colour all scan on a 203 dpi roll", { timeout: 60000 }, () => {
    const queue = [];
    for (const templateId of ["t2x", "t2m", "t3", "t4"])
      for (const theme of ["light", "dark", "warning"])
        queue.push(
          line(
            item(`LGT-AP600-${templateId.toUpperCase()}-${theme[0].toUpperCase()}01`, "Aputure 600d"),
            templateId,
            10,
            { theme }
          )
        );
    const plan = planJob(queue, {
      paperSize: "Roll",
      now: fixedNow,
      settings: SETTINGS,
      items: queue.map((l) => l.item),
    });
    expect(plan.errors).toEqual([]);
    const rows = scanJob(plan, SETTINGS, ROLL_DPI);
    expect(rows).toHaveLength(120);
    expect(compareWithManifest(plan, rows)).toEqual([]);
  });
});

describe("ST-09: every built-in template that carries a QR scans back", () => {
  const qrTemplates = Object.keys(TEMPLATES).filter(
    (id) =>
      labelCodeType({ templateId: id, requested: "qr", settings: SETTINGS, sku: "CAM-1", hasContents: false }) === "qr"
  );

  it("the list covers the templates the job tests above leave out", () => {
    expect(qrTemplates.length).toBeGreaterThan(20);
    for (const id of ["t1", "t1l", "t2l", "tc", "tsq", "tcr", "tov", "t10060", "tsq20", "tcr20"]) {
      expect(qrTemplates).toContain(id);
    }
  });

  for (const [paperSize, dpi] of [
    ["A4", SHEET_DPI],
    ["Roll", ROLL_DPI],
  ]) {
    it(`${paperSize} at ${dpi} dpi: each template's QR reads back to its own SKU`, { timeout: 120000 }, () => {
      const failures = [];
      for (const id of qrTemplates) {
        const queue = [line(item(`TPL-${id.toUpperCase()}-01`, `Template ${id}`), id, 1, { theme: "light" })];
        const plan = planJob(queue, { paperSize, now: fixedNow, settings: SETTINGS, items: queue.map((l) => l.item) });
        if (plan.errors.length) {
          failures.push(`${id}: could not plan (${plan.errors.join("; ")})`);
          continue;
        }
        const rows = scanJob(plan, SETTINGS, dpi);
        const problems = compareWithManifest(plan, rows);
        if (!rows.length) problems.push("nothing was placed");
        if (rows.some((r) => r.code !== "qr" || !r.scanned)) problems.push("a label printed without a readable QR");
        if (problems.length) failures.push(`${id}: ${problems.join("; ")}`);
      }
      expect(failures).toEqual([]);
    });
  }
});
