import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/studio";
const ESBUILD = path.join(MAIN_WT, "node_modules/.bin/esbuild.cmd");

// Bundle a tiny helper module from audit-main-wt (read-only) so TS + ?raw imports work seamlessly.
const entrySrc = `
import stickerSizeMd from ${JSON.stringify(path.join(MAIN_WT, "Sticker size.md").replace(/\\/g, "/"))};
import sharedCatalog from ${JSON.stringify(path.join(MAIN_WT, "src/config/sharedStickerTemplates.v1.json").replace(/\\/g, "/"))};
export { stickerSizeMd, sharedCatalog };
export * from ${JSON.stringify(path.join(MAIN_WT, "src/config/tokens.ts").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/config/fonts.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/codeGeometry.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/qrIdentity.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/smartSizes.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/customDimensions.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/customTemplate.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/legacyGeometryReference.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/layoutDraft.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/layoutArtwork.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/smartStickerLayout.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/manualLabels.js").replace(/\\/g, "/"))};
export * from ${JSON.stringify(path.join(MAIN_WT, "src/utils/warehouseNumbering.js").replace(/\\/g, "/"))};
`;

const bundleEntry = path.join(OUT_DIR, "_metrics_entry.js");
const bundleOut = path.join(OUT_DIR, "_metrics_bundle.mjs");
fs.writeFileSync(bundleEntry, entrySrc);

execFileSync(
  "node",
  [
    path.join(MAIN_WT, "node_modules/esbuild/bin/esbuild"),
    bundleEntry,
    "--bundle",
    "--platform=node",
    "--format=esm",
    "--loader:.md=text",
    `--outfile=${bundleOut}`,
    "--banner:js=import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  ],
  { stdio: "inherit" }
);

const mod = await import(`file:///${bundleOut.replace(/\\/g, "/")}`);
const {
  stickerSizeMd,
  sharedCatalog,
  TEMPLATES,
  TEMPLATE_IDS,
  MORE_TEMPLATE_IDS,
  SIZE_GROUPS,
  DEFAULT_SETTINGS,
  CATEGORIES,
  getEquipmentType,
  suggestTemplate,
  labelShopLink,
  labelQrContent,
  labelPadMm,
  qrOuterMm,
  qrSizeMm,
  codeQuietZoneMm,
  QR_FRAME_MM,
  isRoundTemplate,
  roundCodeMm,
  blackOnThermal,
  emWidth,
  labelQrGeometry,
  sideLogoQrGeometry,
  SIDE_LOGO_TEMPLATE_IDS,
  labelBarcodeGeometry,
  labelCodeType,
  barcodeTooThin,
  SCANNABLE_BAR_MM,
  savedProductQrPayload,
  resolveQrPayload,
  validateQrPrintability,
  smartSizeChoices,
  smartSizePlan,
  validateCustomSize,
  customTemplateId,
  parseCustomTemplate,
  customTemplateDescriptor,
  LEGACY_GEOMETRY,
  DEFAULT_LAYOUT_DRAFT,
  artworkGeometry,
  artworkCapabilities,
  smartStickerLayout,
  MANUAL_LIMITS,
  buildWarehouseBatch,
  manualLabelProblems,
} = mod;

// 1. Parse Sticker size.md rows
const mdLines = stickerSizeMd.split(/\r?\n/);
const tableStart = mdLines.findIndex((l) => /^name\s+Category\s+Recommended Sticker Size$/.test(l.trim()));
const tableEnd = mdLines.findIndex((l, i) => i > tableStart && l.trim().startsWith("Thermal roll sizes"));
const productRows = mdLines.slice(tableStart + 1, tableEnd).filter((l) => l.trim());
const sizeCounts = { large: 0, medium: 0, small: 0, micro: 0, incomplete_or_missing: 0 };
const incompleteRows = [];
const typeMismatches = [];
const typeDistribution = {};
const suggestDistribution = {};
for (const line of productRows) {
  const m = line.match(/^(.+?)\s+(micro|small|medium|large)\s+(.+)$/);
  let name = line;
  if (m) {
    sizeCounts[m[2]]++;
    name = m[1];
  } else {
    sizeCounts.incomplete_or_missing++;
    incompleteRows.push(line);
  }
  const t = getEquipmentType("", name);
  typeDistribution[t] = (typeDistribution[t] || 0) + 1;
  const sg = suggestTemplate("", name);
  suggestDistribution[sg] = (suggestDistribution[sg] || 0) + 1;
  if (/\bmonitor\b/i.test(name) && t !== "Monitor") {
    typeMismatches.push({ name, expected: "Monitor", actual: t });
  }
}

// Check all declared Category values in getEquipmentType
const declaredCategories = [
  "Camera",
  "Lens",
  "Lighting",
  "Light",
  "Grip",
  "Tripod",
  "Audio",
  "Wireless",
  "Wireless Video",
  "Battery / Power",
  "Battery",
  "V-Mount Battery",
  "Monitor",
  "Accessories",
  "Cable",
  "Cables & Connectivity",
  "Cables",
  "Adapter",
  "Case",
  "Gimbal",
  "Other",
];
const categoryResolution = declaredCategories.map((c) => ({
  input: c,
  getEquipmentType: getEquipmentType(c, ""),
  suggestTemplate: suggestTemplate(c, ""),
}));

// Check Monitor name resolution
const monitorNameResolution = [
  { category: "Monitor", name: "Atomos Ninja V+ Kit" },
  { category: "Monitor", name: "Desview S14-HDR 14″ Director Monitor" },
  { category: "", name: "Feelworld 5.5-inch Monitor" },
  { category: "Monitor", name: "PortKeys 8″ Monitor" },
].map((x) => ({ ...x, actual: getEquipmentType(x.category, x.name) }));

// 2. Template inventory & QR/barcode geometry table
const SKUS = {
  short: "C-1",
  std: "CAM-FX3-01",
  long: "LNS-SAMYANG-VAF-100MM-01",
  url: "https://babinrentals.com/products/sony-fx3a-camera-kit?sku=CAM-FX3-01",
};
const templateMetrics = TEMPLATE_IDS.map((id) => {
  const t = TEMPLATES[id];
  const shared = sharedCatalog.templates.find((s) => s.id === id);
  const qrStdLight = labelQrGeometry(id, SKUS.std, { theme: "light", errorCorrectionLevel: "M" });
  const qrStdDark = labelQrGeometry(id, SKUS.std, { theme: "dark", errorCorrectionLevel: "M" });
  const qrStdWarn = labelQrGeometry(id, SKUS.std, { theme: "warning", errorCorrectionLevel: "M" });
  const qrUrlLight = labelQrGeometry(id, SKUS.url, { theme: "light", errorCorrectionLevel: "M" });
  const qrUrlHLight = labelQrGeometry(id, SKUS.url, { theme: "light", errorCorrectionLevel: "H" });
  const qrStdRoll = SIDE_LOGO_TEMPLATE_IDS.includes(id)
    ? sideLogoQrGeometry(id, SKUS.std, { theme: "light", paperSize: "Roll", rollDpi: 203 })
    : validateQrPrintability({ payload: SKUS.std, templateId: id, theme: "light", paperSize: "Roll", rollDpi: 203 });
  const qrUrlRoll = SIDE_LOGO_TEMPLATE_IDS.includes(id)
    ? sideLogoQrGeometry(id, SKUS.url, { theme: "light", paperSize: "Roll", rollDpi: 203 })
    : validateQrPrintability({ payload: SKUS.url, templateId: id, theme: "light", paperSize: "Roll", rollDpi: 203 });
  const barShort = labelBarcodeGeometry(id, SKUS.short);
  const barStd = labelBarcodeGeometry(id, SKUS.std);
  const barLong = labelBarcodeGeometry(id, SKUS.long);
  const resolvedBarStd = labelCodeType({ templateId: id, requested: "barcode", settings: { ...DEFAULT_SETTINGS, codeOnSmallLabels: true }, sku: SKUS.std });
  const resolvedBarLong = labelCodeType({ templateId: id, requested: "barcode", settings: { ...DEFAULT_SETTINGS, codeOnSmallLabels: true }, sku: SKUS.long });

  return {
    id,
    name: t.name,
    w: t.w,
    h: t.h,
    shape: t.shape || "rect",
    bleed: t.bleed,
    safe: t.safe,
    studioOnly: Boolean(t.studioOnly),
    selectableForOs: shared?.selectable_for_os ?? null,
    sideLogoLayout: SIDE_LOGO_TEMPLATE_IDS.includes(id),
    qrOuterMm: qrOuterMm(id),
    qrSizeLightMm: qrSizeMm(id, { theme: "light" }),
    qrSizeDarkMm: qrSizeMm(id, { theme: "dark" }),
    qrStdLight: qrStdLight && {
      modules: qrStdLight.modules,
      margin: qrStdLight.marginModules,
      moduleMm: +qrStdLight.moduleMm.toFixed(3),
      quietModules: +qrStdLight.quietModules.toFixed(2),
      outerMm: qrStdLight.outerMm ?? qrOuterMm(id),
      safe: qrStdLight.safe,
    },
    qrStdDark: qrStdDark && {
      moduleMm: +qrStdDark.moduleMm.toFixed(3),
      quietModules: +qrStdDark.quietModules.toFixed(2),
    },
    qrStdWarn: qrStdWarn && {
      moduleMm: +qrStdWarn.moduleMm.toFixed(3),
      quietModules: +qrStdWarn.quietModules.toFixed(2),
    },
    qrUrlLight: qrUrlLight && {
      modules: qrUrlLight.modules,
      margin: qrUrlLight.marginModules,
      moduleMm: +qrUrlLight.moduleMm.toFixed(3),
      quietModules: +qrUrlLight.quietModules.toFixed(2),
      outerMm: qrUrlLight.outerMm ?? qrOuterMm(id),
      safe: qrUrlLight.safe,
    },
    qrUrlHLight: qrUrlHLight && {
      modules: qrUrlHLight.modules,
      margin: qrUrlHLight.marginModules,
      moduleMm: +qrUrlHLight.moduleMm.toFixed(3),
      quietModules: +qrUrlHLight.quietModules.toFixed(2),
    },
    qrStdRollModuleMm: qrStdRoll?.moduleMm != null ? +qrStdRoll.moduleMm.toFixed(3) : null,
    qrUrlRollModuleMm: qrUrlRoll?.moduleMm != null ? +qrUrlRoll.moduleMm.toFixed(3) : null,
    barShortMm: barShort && +barShort.barMm.toFixed(3),
    barStdMm: barStd && +barStd.barMm.toFixed(3),
    barLongMm: barLong && +barLong.barMm.toFixed(3),
    barcodeStdResolvesTo: resolvedBarStd,
    barcodeLongResolvesTo: resolvedBarLong,
    defaultCodeOnSmallOff: labelCodeType({ templateId: id, requested: "qr", settings: DEFAULT_SETTINGS, sku: SKUS.std }),
    smartChoices: smartSizeChoices(id),
  };
});

// 3. Smart 7-step size distribution check
const sampleItem = { id: "it1", sku: "CAM-FX3-01", name: "Sony FX3A Camera Kit", category: "Camera" };
const smartPlans = {};
for (const base of ["t4", "t3", "t2m", "t2x", "t2", "t1l", "t1", "tsq", "tcr", "tov", "tc"]) {
  smartPlans[base] = {};
  for (const qty of [1, 7, 8, 14, 15, 20, 500]) {
    try {
      smartPlans[base][qty] = smartSizePlan({ item: sampleItem, base, quantity: qty }).map((r) => `${r.templateId}:${r.qty}`);
    } catch (e) {
      smartPlans[base][qty] = `ERR: ${e.message}`;
    }
  }
}

// 4. StickerRender logo / sideLogoH / topRow math check for main f621d49 AND fix/sticker-live-cutoffs a6755f9
const LOGO_FRAME_MM = 0.3;
const LOGO_ASPECT = 600 / 393;
const logoRoom = (h) => Math.min(2.2, Math.max(0.5, h * 0.1));
const logoInsetFor = (h) => (LOGO_FRAME_MM + logoRoom(h)) * 2;
const logoWidthFor = (h) => (h - logoInsetFor(h)) * LOGO_ASPECT + logoInsetFor(h);
const logoHeightFor = (w) => {
  let lo = 0, hi = w;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (logoWidthFor(mid) > w) hi = mid; else lo = mid;
  }
  return lo;
};
const NAME_MIN_MM = 1.8;
const LOGO_MIN_MM = 6;
const LOGO_KEEP_MM = 3;
const LOGO_MIN_W = logoWidthFor(LOGO_MIN_MM);
const LOGO_KEEP_W = logoWidthFor(LOGO_KEEP_MM);

function fitLogoWord({ roomMm, logoOn, logoW, logoH, wordMm, wordEm, wordOn }) {
  const base = { changed: false, logoW, logoH, wordMm, capMm: null, branch: "unchanged" };
  const wordW = (mm) => (wordOn ? mm * wordEm : 0);
  if (!logoOn) {
    if (wordW(wordMm) <= roomMm) return base;
    return { changed: true, logoW: 0, logoH: 0, wordMm: Math.min(wordMm, Math.max(NAME_MIN_MM, roomMm / wordEm)), capMm: roomMm, branch: "no-logo" };
  }
  if (!wordOn) {
    if (logoW <= roomMm) return base;
    return { changed: true, logoW: roomMm, logoH: logoHeightFor(roomMm), wordMm, capMm: null, branch: "no-word" };
  }
  if (logoW <= roomMm - wordW(wordMm)) return base;
  const rest = roomMm - wordW(wordMm);
  const legibleW = Math.min(LOGO_MIN_W, logoW);
  if (rest >= legibleW) return { changed: true, logoW: rest, logoH: logoHeightFor(rest), wordMm, capMm: wordW(wordMm), branch: "shrink-logo" };
  const fitMm = (roomMm - legibleW) / wordEm;
  if (fitMm >= NAME_MIN_MM) return { changed: true, logoW: legibleW, logoH: logoHeightFor(legibleW), wordMm: Math.min(wordMm, fitMm), capMm: roomMm - legibleW, branch: "shrink-word" };
  const floorRest = roomMm - wordEm * NAME_MIN_MM;
  const keepW = Math.min(LOGO_KEEP_W, logoW);
  if (floorRest >= keepW) {
    const floorLogoW = Math.min(floorRest, logoW);
    return { changed: true, logoW: floorLogoW, logoH: logoHeightFor(floorLogoW), wordMm: NAME_MIN_MM, capMm: wordEm * NAME_MIN_MM, branch: "floor-logo" };
  }
  return { changed: true, logoW: keepW, logoH: logoHeightFor(keepW), wordMm: NAME_MIN_MM, capMm: roomMm - keepW, branch: "LOGO_KEEP_MM_3mm_floor" };
}

// Evaluate a6755f9 on 40x25, 45x25 (t2l), 45x29, 51x25 (t2x), 62x29 (t2m), 70x30 (t3), 100x45 (t4)
const cutoffCases = [];
for (const cfg of [
  { id: "t2l", w: 45, h: 25 },
  { id: "t2x", w: 51, h: 25 },
  { id: "t2m", w: 62, h: 29 },
  { id: "t3", w: 70, h: 30 },
  { id: "t4", w: 100, h: 45 },
  { id: "custom-40x30", w: 40, h: 30 },
  { id: "custom-45x30", w: 45, h: 30 },
  { id: "custom-45x40", w: 45, h: 40 },
]) {
  for (const code of ["qr", "barcode", "none"]) {
    for (const catWord of ["CAMERA", "LIGHTING", "ACCESSORIES", "BATTERY / POWER"]) {
      const pad = cfg.h <= 19 ? 1.5 : cfg.h <= 30 ? 2.5 : 4;
      const inner = cfg.h - pad * 2;
      const qrMm = code === "qr" ? Math.min(inner, cfg.w * (cfg.h <= 25 && cfg.w <= 45 ? 0.38 : 0.44)) : 0;
      const sideLogo = (code === "none" && cfg.h >= 25) || (cfg.id === "t4" && code === "qr");
      const sideLogoMaxW = (cfg.w - pad * 2) * (cfg.id === "t4" && code === "qr" ? 0.21 : 0.4);
      let sideLogoH = sideLogo ? inner : 0;
      while (sideLogoH > 0 && logoWidthFor(sideLogoH) > sideLogoMaxW) sideLogoH -= 0.1;
      const sideLogoW = sideLogo ? logoWidthFor(sideLogoH) : 0;
      const textW = cfg.w - pad * 2 - (qrMm ? qrMm + 1.2 : 0) - (sideLogo ? sideLogoW + 1.2 : 0);
      const badgeMm = cfg.h >= 45 ? 5 : Math.min(cfg.h * 0.22, 4.4);
      const logoMm = cfg.h * (code === "barcode" ? 0.21 : cfg.h >= 45 ? 0.27 : 0.32);
      const footMm = Math.max(2.1, cfg.h * 0.072); // ignoring fitH for upper bound or compute rough fitH
      const catEm = emWidth(catWord) + 0.08 * catWord.length;
      const topWordOn = cfg.h >= 29 && !(code === "barcode" && cfg.h >= 45);
      if (!sideLogo && !(code === "barcode" && cfg.h >= 45)) {
        const topBadgeMm = badgeMm;
        const topBlockMm = topBadgeMm + (topWordOn ? 0.9 : 0);
        const topLogoH = logoMm;
        const topLogoW = Math.min(logoWidthFor(topLogoH), textW);
        const fit = fitLogoWord({
          roomMm: textW - topBlockMm - 1,
          logoOn: true,
          logoW: topLogoW,
          logoH: topLogoH,
          wordMm: footMm,
          wordEm: catEm,
          wordOn: topWordOn,
        });
        if (fit.changed && fit.logoW <= LOGO_MIN_W) {
          cutoffCases.push({
            id: cfg.id,
            w: cfg.w,
            h: cfg.h,
            code,
            catWord,
            textW: +textW.toFixed(2),
            origLogoW: +topLogoW.toFixed(2),
            origLogoH: +topLogoH.toFixed(2),
            newLogoW: +fit.logoW.toFixed(2),
            newLogoH: +fit.logoH.toFixed(2),
            newWordMm: +fit.wordMm.toFixed(2),
            capMm: fit.capMm != null ? +fit.capMm.toFixed(2) : null,
            branch: fit.branch,
          });
        }
      }
    }
  }
}

// Also compute main f621d49 negative sideLogoH case
const negSideLogoCheck = [];
for (const h of [25, 29, 30, 40, 45]) {
  for (const w of [20, 25, 30, 45, 51, 100]) {
    const pad = h <= 30 ? 2.5 : 4;
    const inner = h - pad * 2;
    const maxW = (w - pad * 2) * 0.4;
    let sH = inner;
    while (sH > 0 && logoWidthFor(sH) > maxW) sH -= 0.1;
    if (sH < 0 || sH < logoInsetFor(Math.max(0, sH))) {
      negSideLogoCheck.push({ w, h, inner, maxW: +maxW.toFixed(2), finalSideLogoH: +sH.toFixed(3), inset: +logoInsetFor(Math.max(0, sH)).toFixed(2) });
    }
  }
}

// 5. Seed item & onUpdateProductUrl bug check
const seedItem = { id: "1", name: "Sony FX3A Cinema Camera", sku: "CAM-FX3-01", category: "Camera", qr_url: "https://babinrentals.com/items/CAM-FX3-01" };
const updatedViaDesigner = { id: "2", name: "Sigma 24-70mm", sku: "LNS-SIG-2470", category: "Lens", product_url: "https://babinrentals.com/products/sigma-24-70", public_url: "https://babinrentals.com/products/sigma-24-70" };
const validShopItem = { id: "3", name: "Sony FX3A", sku: "CAM-FX3-01", category: "Camera", qr_url: "https://babinrentals.com/products/sony-fx3a-camera-kit" };

const urlChecks = {
  seedItemLabelShopLink: labelShopLink(seedItem, { website: "babinrentals.com" }),
  seedItemSavedProductQrPayload: savedProductQrPayload(seedItem, "t3"),
  designerUpdatedSavedProductQrPayload: savedProductQrPayload(updatedViaDesigner, "t3"),
  designerUpdatedResolveQrPayload: resolveQrPayload({ item: updatedViaDesigner, templateId: "t3", qrConfig: { mode: "dual-purpose" } }),
  validShopItemResolved: savedProductQrPayload(validShopItem, "t3"),
  manualWithCustomUrlResolve: resolveQrPayload({
    item: { id: "manual:MKT-01", manual: true, name: "Promo", sku: "MKT-01", category: "Manual" },
    templateId: "t3",
    qrConfig: { mode: "custom-url", customUrl: "https://babinrentals.com/promo" },
  }),
};

// 6. Warehouse badge/title length mismatch vs manualLabelProblems
const wh18Badge = buildWarehouseBatch({ warehouse: "WH1", rack: "RACK-A", prefix: "LOC-", start: 1, end: 2, padding: 2, badge: "123456789012345678" });
const whLongTitle = buildWarehouseBatch({ warehouse: "CENTRAL-WAREHOUSE-NORTH1", rack: "RACK-CAMERA-SHELF-SECTION", shelf: "LEVEL-TWO-UPPER", bin: "BIN-A1", prefix: "LOC-", start: 1, end: 1, padding: 2, badge: "RACK" });

// 7. Geometry engines comparison
const legacyComparison = Object.values(LEGACY_GEOMETRY).map((l) => {
  const cur = TEMPLATES[l.oldId];
  return {
    oldId: l.oldId,
    legacySize: `${l.w}×${l.h}`,
    currentSize: cur ? `${cur.w}×${cur.h}` : "missing",
    matches: cur ? cur.w === l.w && cur.h === l.h && cur.bleed === l.bleed && cur.safe === l.safe : false,
  };
});

// 8. Check LOGO_KEEP_W and LOGO_MIN_W exact numbers
const logoConstants = {
  LOGO_MIN_MM,
  LOGO_MIN_W: +LOGO_MIN_W.toFixed(3),
  LOGO_KEEP_MM,
  LOGO_KEEP_W: +LOGO_KEEP_W.toFixed(3),
  insetAt3: +logoInsetFor(3).toFixed(3),
  insetAt6: +logoInsetFor(6).toFixed(3),
  insetAt10: +logoInsetFor(10).toFixed(3),
  // Also check t4 caseSideLogo mismatch (unframed compactLogo drawn inside inset-padded box)
  t4CaseSideLogo: (() => {
    const pad = 4, inner = 37, maxW = (100 - 8) * 0.21;
    let h = inner;
    while (h > 0 && logoWidthFor(h) > maxW) h -= 0.1;
    return { inner, maxW: +maxW.toFixed(2), h: +h.toFixed(2), w: +logoWidthFor(h).toFixed(2), inset: +logoInsetFor(h).toFixed(2) };
  })(),
};

const result = {
  generatedAt: new Date().toISOString(),
  templateCount: TEMPLATE_IDS.length,
  sizeGroupCount: SIZE_GROUPS.length,
  moreTemplateIds: MORE_TEMPLATE_IDS,
  stickerSizeMd: {
    totalRows: productRows.length,
    sizeCounts,
    incompleteCount: incompleteRows.length,
    sampleIncomplete: incompleteRows.slice(0, 6),
    typeDistribution,
    suggestDistribution,
    monitorNameMismatchesCount: typeMismatches.length,
    sampleMonitorMismatches: typeMismatches.slice(0, 5),
  },
  categoryResolution,
  monitorNameResolution,
  SCANNABLE_BAR_MM,
  templateMetrics,
  smartPlans,
  logoConstants,
  cutoffCasesA6755f9: cutoffCases,
  negSideLogoCheckMain: negSideLogoCheck,
  urlChecks,
  warehouseMismatch: {
    badge18: { ok: wh18Badge.ok, error: wh18Badge.error },
    longTitle: { ok: whLongTitle.ok, error: whLongTitle.error },
    manualLimits: MANUAL_LIMITS,
  },
  legacyComparison,
};

fs.writeFileSync(path.join(OUT_DIR, "metrics.json"), JSON.stringify(result, null, 2));
console.log("Wrote metrics.json");
console.log("Sticker size.md rows:", result.stickerSizeMd.totalRows, result.stickerSizeMd.sizeCounts);
console.log("Monitor mismatches in Sticker size.md:", result.stickerSizeMd.monitorNameMismatchesCount);
console.log("monitorNameResolution:", JSON.stringify(monitorNameResolution));
console.log("logoConstants:", JSON.stringify(logoConstants));
console.log("a6755f9 cutoff cases:", cutoffCases.length, cutoffCases.filter((c) => c.branch === "LOGO_KEEP_MM_3mm_floor").slice(0, 5));
console.log("urlChecks:", JSON.stringify(urlChecks, null, 2));
console.log("warehouseMismatch:", JSON.stringify(result.warehouseMismatch));
console.log("legacyComparison mismatches:", legacyComparison.filter((x) => !x.matches));
console.log("negSideLogoCheckMain:", negSideLogoCheck);
