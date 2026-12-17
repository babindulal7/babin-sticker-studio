import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print";
fs.mkdirSync(OUT_DIR, { recursive: true });

const imp = (rel) => import(pathToFileURL(path.join(MAIN_WT, rel)).href);

const QRCode = (await imp("node_modules/qrcode/lib/index.js")).default;
const JsBarcode = (await imp("node_modules/jsbarcode/bin/JsBarcode.js")).default;
const tokens = await imp("src/config/tokens.js");
const qrIdentity = await imp("src/utils/qrIdentity.js");
const codeGeometry = await imp("src/utils/codeGeometry.js");
const codeDecode = await imp("src/utils/codeDecode.js");
const printUtils = await imp("src/utils/printUtils.js");
const jobPlanner = await imp("src/utils/jobPlanner.js");
const jobBundle = await imp("src/utils/jobBundle.js");
const cutterUtils = await imp("src/utils/cutterUtils.js");
const calibration = await imp("src/utils/calibration.js");
const mediaProfiles = await imp("src/utils/mediaProfiles.js");
const jobHistory = await imp("src/utils/jobHistory.js");
const jobHistoryActions = await imp("src/utils/jobHistoryActions.js");
const directPrintHistory = await imp("src/utils/directPrintHistory.js");
const customTemplate = await imp("src/utils/customTemplate.js");
const multiSizeQueue = await imp("src/utils/multiSizeQueue.js");

// Helper: replicate QrCodeSvg SVG output
function renderQrSvgString({ value, margin = 0, errorCorrectionLevel = "M", fgColor = "#000000", bgColor = "transparent" }) {
  const ecLevel = ["L", "M", "Q", "H"].includes(errorCorrectionLevel) ? errorCorrectionLevel : "M";
  const qr = QRCode.create(String(value), { errorCorrectionLevel: ecLevel });
  const modCount = qr.modules.size;
  const total = modCount + margin * 2;
  const paths = [];
  for (let r = 0; r < modCount; r++) {
    for (let c = 0; c < modCount; c++) {
      if (qr.modules.get(r, c)) paths.push(`M${c + margin},${r + margin}h1v1h-1z`);
    }
  }
  const rect = bgColor !== "transparent" ? `<rect width="${total}" height="${total}" fill="${bgColor}"/>` : "";
  return `<svg viewBox="0 0 ${total} ${total}">${rect}<path d="${paths.join(" ")}" fill="${fgColor}"/></svg>`;
}

// Replicate StickerRender's actual rendered QR outer/draw/margin math for parity check
function stickerRenderQrMath(templateId, payload, { theme = "light", hasContents = false, ec = "M", sizePreset = "auto", settingsPaperSize = "A4" }) {
  const id = tokens.resolveLayoutTemplateId(templateId);
  const t = tokens.layoutTemplate(id);
  const code = tokens.resolveCodeType({ templateId: id, requested: "qr", settings: { ...tokens.DEFAULT_SETTINGS, codeOnSmallLabels: true } });
  if (code !== "qr") return { hasQr: false, outerMm: 0, drawMm: 0, marginModules: 0, moduleMm: 0, quietModules: 0, branch: "text-only" };
  const isSideLogo = codeGeometry.SIDE_LOGO_TEMPLATE_IDS.includes(id) && sizePreset === "auto";
  const framed = theme !== "dark" && id !== "t1";
  const gapMm = framed ? tokens.codeQuietZoneMm("warning", t.h) : theme === "dark" ? tokens.codeQuietZoneMm("dark", t.h) : id === "t1" ? 0.9 : tokens.codeQuietZoneMm(theme, t.h);
  const inset = framed ? tokens.codeQuietZoneMm("warning", t.h) + tokens.QR_FRAME_MM : tokens.codeQuietZoneMm(theme, t.h);

  if (isSideLogo) {
    const g = codeGeometry.sideLogoQrGeometry(id, payload, { theme, errorCorrectionLevel: ec, paperSize: settingsPaperSize });
    if (!g) return { hasQr: false, outerMm: 0, drawMm: 0, marginModules: 0, moduleMm: 0, quietModules: 0, branch: "sideLogo-empty" };
    return { hasQr: true, outerMm: g.outerMm, drawMm: g.drawMm, marginModules: g.marginModules, moduleMm: g.moduleMm, quietModules: g.quietModules, branch: "sideLogo" };
  }
  const qrMult = sizePreset === "compact" ? 0.86 : sizePreset === "large" ? 1.12 : 1;
  const legacyG = codeGeometry.labelQrGeometry(id, payload, { theme, hasContents, errorCorrectionLevel: ec, legacy: true });
  const marginModules = legacyG?.marginModules ?? 0;
  const modules = legacyG?.modules ?? 0;
  const isRoundOrSquare = tokens.isRoundTemplate(t) || id === "tsq";
  let outerMm;
  if (isRoundOrSquare) {
    outerMm = tokens.isRoundTemplate(t) ? tokens.roundCodeMm(t) : tokens.qrOuterMm(id);
  } else if (id === "t1" || id === "tc" || id === "t1l" || id === "t2") {
    outerMm = tokens.qrOuterMm(id);
  } else {
    const pad = tokens.labelPadMm(t, hasContents);
    const inner = t.h - pad * 2;
    const baseOuter = tokens.qrOuterMm(id, { hasContents });
    outerMm = Math.min(inner, baseOuter * qrMult);
  }
  const drawMm = Math.max(0, outerMm - inset * 2);
  const moduleMm = modules > 0 ? drawMm / (modules + 2 * marginModules) : 0;
  const quietMm = gapMm + marginModules * moduleMm;
  const quietModules = moduleMm > 0 ? quietMm / moduleMm : 0;
  return { hasQr: drawMm > 0, outerMm, drawMm, marginModules, moduleMm, quietModules, branch: isRoundOrSquare ? "round/square" : id === "t1" || id === "tc" || id === "t1l" || id === "t2" ? "fixed" : "general" };
}

// ---------------------------------------------------------------------------
// 1. QR Decode & Geometry Matrix
// ---------------------------------------------------------------------------
const syntheticItems = {
  demoItem: {
    id: "item-demo",
    sku: "CAM-FX3-01",
    name: "Sony FX3 Cinema Line Camera Kit",
    category: "Camera",
    qr_url: "https://babinrentals.com/items/CAM-FX3-01",
    qrToken: "7Kp4mN9xQ2aB",
  },
  validProductItem: {
    id: "item-prod",
    sku: "CAM-FX3-01",
    name: "Sony FX3 Cinema Line Camera Kit",
    category: "Camera",
    qr_url: "https://babinrentals.com/products/sony-fx3-cinema-camera",
    qrToken: "7Kp4mN9xQ2aB",
  },
  caseWithContents: {
    id: "item-case",
    sku: "CASE-FX3-01",
    name: "FX3 Flight Case",
    category: "Case",
    contents: "1x Sony FX3 Body\n2x V-Mount 99Wh\n1x Charger",
    qr_url: "https://babinrentals.com/products/fx3-flight-case",
    qrToken: "9Lm5nP8yR3bC",
  },
};

const templateIds = [
  ...tokens.TEMPLATE_IDS,
  customTemplate.customTemplateId({ shape: "rect", w: 60, h: 30, radius: 0 }),
  customTemplate.customTemplateId({ shape: "rounded", w: 60, h: 30, radius: 1.5 }),
  customTemplate.customTemplateId({ shape: "circle", w: 50, h: 50, radius: 0 }),
  customTemplate.customTemplateId({ shape: "oval", w: 60, h: 35, radius: 0 }),
];

const dualTokenUrl = qrIdentity.buildDualPurposeQrUrl("7Kp4mN9xQ2aB");
const customUrlVal = "https://babinrentals.com/products/sony-fx3-cinema-camera?unit=01";

const modeSpecs = [
  { id: "sku-only", label: "sku-only", payloadFn: (item) => qrIdentity.resolveQrPayload({ item, qrConfig: { mode: "sku-only" } }) },
  { id: "dual-purpose-demo", label: "dual-purpose (demo /items/)", payloadFn: (item) => qrIdentity.resolveQrPayload({ item: { ...item, qr_url: "https://babinrentals.com/items/CAM-FX3-01" }, qrConfig: { mode: "dual-purpose" } }) },
  { id: "dual-purpose-product", label: "dual-purpose (/products/?sku=)", payloadFn: (item) => qrIdentity.resolveQrPayload({ item: { ...item, qr_url: "https://babinrentals.com/products/sony-fx3-cinema-camera" }, qrConfig: { mode: "dual-purpose" } }) },
  { id: "dual-purpose-token", label: "dual-purpose (/e/<12-char>)", payloadFn: () => dualTokenUrl },
  { id: "website-only", label: "website-only (/products/)", payloadFn: (item) => qrIdentity.resolveQrPayload({ item: { ...item, qr_url: "https://babinrentals.com/products/sony-fx3-cinema-camera" }, qrConfig: { mode: "website-only" } }) },
  { id: "custom-url", label: "custom-url", payloadFn: () => qrIdentity.resolveQrPayload({ item: syntheticItems.validProductItem, qrConfig: { mode: "custom-url", customUrl: customUrlVal } }) },
];

const qrMatrixRows = [];
for (const tid of templateIds) {
  const t = tokens.layoutTemplate(tid);
  const isTextOnly = tokens.TEXT_ONLY_TEMPLATES.includes(tid);
  for (const mode of modeSpecs) {
    for (const ec of ["L", "M", "Q", "H"]) {
      for (const theme of ["light", "dark", "warning"]) {
        const expected = mode.payloadFn(syntheticItems.validProductItem);
        const vpSheet = qrIdentity.validateQrPrintability({ payload: expected, templateId: tid, theme, errorCorrectionLevel: ec, sizePreset: "auto", paperSize: "A4" });
        const vpRoll203 = qrIdentity.validateQrPrintability({ payload: expected, templateId: tid, theme, errorCorrectionLevel: ec, sizePreset: "auto", paperSize: "Roll", rollDpi: 203 });
        const vpRoll300 = qrIdentity.validateQrPrintability({ payload: expected, templateId: tid, theme, errorCorrectionLevel: ec, sizePreset: "auto", paperSize: "Roll", rollDpi: 300 });

        let decodedText = null;
        let decodeOk = false;
        let decodeError = null;
        let marginInSvg = null;
        let svgVersion = null;
        let svgEc = null;

        if (!isTextOnly && expected) {
          try {
            const svg = renderQrSvgString({
              value: expected,
              margin: vpSheet.marginModules ?? 0,
              errorCorrectionLevel: ec,
              fgColor: "#000000",
              bgColor: "#FFFFFF",
            });
            marginInSvg = codeDecode.qrSvgMarginModules(svg);
            const d = codeDecode.decodeQrSvg(svg);
            decodedText = d.text;
            decodeOk = d.text === expected && d.ecLevel === ec;
            svgVersion = d.version;
            svgEc = d.ecLevel;
          } catch (e) {
            decodeError = e.message;
          }
        }

        qrMatrixRows.push({
          templateId: tid,
          size: t.size,
          w: t.w,
          h: t.h,
          shape: t.shape || "rect",
          isTextOnly,
          mode: mode.id,
          ec,
          theme,
          expected,
          decoded: decodedText,
          decodeOk: isTextOnly ? "N/A" : decodeOk,
          decodeError,
          version: vpSheet.version,
          svgVersion,
          svgEc,
          modules: vpSheet.modules,
          marginModules: vpSheet.marginModules,
          marginInSvg,
          sheetModuleMm: Number(vpSheet.moduleMm.toFixed(4)),
          roll203ModuleMm: Number(vpRoll203.moduleMm.toFixed(4)),
          roll300ModuleMm: Number(vpRoll300.moduleMm.toFixed(4)),
          quietModulesSheet: Number(vpSheet.quietModules.toFixed(2)),
          quietModulesRoll203: Number(vpRoll203.quietModules.toFixed(2)),
          quietModulesRoll300: Number(vpRoll300.quietModules.toFixed(2)),
          targetQuietModules: vpSheet.targetQuietModules,
          passSheet025: isTextOnly ? "N/A" : vpSheet.moduleMm >= 0.25 - 1e-6,
          passRoll203_0375: isTextOnly ? "N/A" : vpRoll203.moduleMm >= 0.375 - 1e-6,
          passRoll300_0254: isTextOnly ? "N/A" : vpRoll300.moduleMm >= 0.254 - 1e-6,
          passIsoQuiet4: isTextOnly ? "N/A" : vpSheet.quietModules >= 4 - 1e-6,
          vpSheetLevel: vpSheet.level,
          vpRoll203Level: vpRoll203.level,
          vpRoll300Level: vpRoll300.level,
          vpIssuesRoll203: vpRoll203.issues,
        });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Render vs Validator Parity Checks (sizePreset, contents, Roll vs A4)
// ---------------------------------------------------------------------------
const parityChecks = [];

// 2a. sizePreset clamping & margin mismatch
for (const tid of ["t1", "t1l", "t2", "t2x", "t2l", "t2m", "t3", "t4", "tsq", "tcr", "tov"]) {
  for (const preset of ["auto", "compact", "standard", "large"]) {
    const payload = tid === "t4" ? "https://babinrentals.com/products/fx3-flight-case?sku=CASE-FX3-01" : "CAM-FX3-01";
    const vp = qrIdentity.validateQrPrintability({ payload, templateId: tid, theme: "light", hasContents: false, errorCorrectionLevel: "M", sizePreset: preset, paperSize: "A4" });
    const sr = stickerRenderQrMath(tid, payload, { theme: "light", hasContents: false, ec: "M", sizePreset: preset, settingsPaperSize: "A4" });
    const delta = Math.abs(vp.moduleMm - sr.moduleMm);
    if (delta > 0.002 || vp.marginModules !== sr.marginModules) {
      parityChecks.push({
        check: "validateQrPrintability_vs_StickerRender_sizePreset",
        templateId: tid,
        sizePreset: preset,
        payload,
        vpModuleMm: Number(vp.moduleMm.toFixed(4)),
        srModuleMm: Number(sr.moduleMm.toFixed(4)),
        deltaMm: Number(delta.toFixed(4)),
        vpMargin: vp.marginModules,
        srMargin: sr.marginModules,
        srBranch: sr.branch,
      });
    }
  }
}

// 2b. PrintView switched to Roll while settings.paperSize stays "A4" on side-logo templates
for (const tid of codeGeometry.SIDE_LOGO_TEMPLATE_IDS) {
  for (const payload of ["CAM-FX3-01", "https://babinrentals.com/products/sony-fx3-cinema-camera?sku=CAM-FX3-01", dualTokenUrl]) {
    const planVp = qrIdentity.validateQrPrintability({ payload, templateId: tid, theme: "light", errorCorrectionLevel: "M", sizePreset: "auto", paperSize: "Roll", rollDpi: 203 });
    const srA4 = stickerRenderQrMath(tid, payload, { theme: "light", ec: "M", sizePreset: "auto", settingsPaperSize: "A4" });
    const plan300 = qrIdentity.validateQrPrintability({ payload, templateId: tid, theme: "light", errorCorrectionLevel: "M", sizePreset: "auto", paperSize: "Roll", rollDpi: 300 });
    const srRoll203 = codeGeometry.sideLogoQrGeometry(tid, payload, { theme: "light", errorCorrectionLevel: "M", paperSize: "Roll", rollDpi: 203 });
    if (Math.abs(planVp.moduleMm - srA4.moduleMm) > 0.001 || Math.abs(plan300.moduleMm - srRoll203.moduleMm) > 0.001) {
      parityChecks.push({
        check: "sideLogo_settingsPaperSize_and_rollDpi_drift",
        templateId: tid,
        payload,
        planRoll203ModuleMm: Number(planVp.moduleMm.toFixed(4)),
        planRoll203OuterMm: srRoll203.outerMm,
        planRoll300ModuleMm: Number(plan300.moduleMm.toFixed(4)),
        stickerRenderWithSettingsA4ModuleMm: Number(srA4.moduleMm.toFixed(4)),
        stickerRenderWithSettingsA4OuterMm: srA4.outerMm,
        stickerRenderWithRoll203NoDpiModuleMm: Number(srRoll203.moduleMm.toFixed(4)),
      });
    }
  }
}

// 2c. hasContents mismatch (t.h >= 45 vs missing check in jobPlanner:625)
const tsqItemWithContents = { id: "tsq-1", sku: "CASE-SQ-01", name: "Square Case", category: "Case", contents: "1x Body\n2x Batt" };
const tsqPlan = jobPlanner.planJob([{ item: tsqItemWithContents, templateId: "tsq", qty: 1, options: { theme: "light", codeType: "barcode" } }], { paperSize: "A4" });
const tsqBarPlanner = codeGeometry.labelBarcodeGeometry("tsq", tsqItemWithContents.sku, { hasContents: true, logoHidden: false });
const tsqBarRender = codeGeometry.labelBarcodeGeometry("tsq", tsqItemWithContents.sku, { hasContents: false, logoHidden: false });
const tsqQrPlanner = qrIdentity.validateQrPrintability({ payload: "CASE-SQ-01", templateId: "tsq", theme: "light", hasContents: true });
const tsqQrRender = qrIdentity.validateQrPrintability({ payload: "CASE-SQ-01", templateId: "tsq", theme: "light", hasContents: false });
const tsqCodePlanner = codeGeometry.labelCodeType({ templateId: "tsq", requested: "barcode", settings: { defaultCodeType: "barcode", codeOnSmallLabels: true }, sku: tsqItemWithContents.sku, hasContents: true });
const tsqCodeRender = codeGeometry.labelCodeType({ templateId: "tsq", requested: "barcode", settings: { defaultCodeType: "barcode", codeOnSmallLabels: true }, sku: tsqItemWithContents.sku, hasContents: false });

const t4CaseVpWith = qrIdentity.validateQrPrintability({ payload: syntheticItems.caseWithContents.qr_url + "?sku=" + syntheticItems.caseWithContents.sku, templateId: "t4", theme: "light", hasContents: true });
const t4CaseVpWithout = qrIdentity.validateQrPrintability({ payload: syntheticItems.caseWithContents.qr_url + "?sku=" + syntheticItems.caseWithContents.sku, templateId: "t4", theme: "light", hasContents: false });

const hasContentsParity = {
  tsq: {
    plannerPadMm: tokens.labelPadMm(tokens.layoutTemplate("tsq"), true),
    renderPadMm: tokens.labelPadMm(tokens.layoutTemplate("tsq"), false),
    plannerBarcodeWidthMm: Number(tsqBarPlanner.widthMm.toFixed(3)),
    plannerBarMm: Number(tsqBarPlanner.barMm.toFixed(4)),
    renderBarcodeWidthMm: Number(tsqBarRender.widthMm.toFixed(3)),
    renderBarMm: Number(tsqBarRender.barMm.toFixed(4)),
    plannerCodeType: tsqCodePlanner,
    renderCodeType: tsqCodeRender,
    plannerQrOuterMm: tokens.qrOuterMm("tsq", { hasContents: true }),
    renderQrOuterMm: tokens.qrOuterMm("tsq", { hasContents: false }),
    plannerQrModuleMm: Number(tsqQrPlanner.moduleMm.toFixed(4)),
    renderQrModuleMm: Number(tsqQrRender.moduleMm.toFixed(4)),
  },
  // Test a SKU where tsq barcode flips between barcode (hasContents=true -> pad 3, textW 34) and qr (hasContents=false -> pad 4, textW 32)
  tsqFlipTest: (() => {
    const sku = "CAM-FX3-999"; // check length
    const out = [];
    for (const testSku of ["A12", "FX3-01", "AB-1234", "CAM-FX3", "CAM-FX31", "CAM-FX3-0", "CAM-FX3-01"]) {
      const bp = codeGeometry.labelBarcodeGeometry("tsq", testSku, { hasContents: true });
      const br = codeGeometry.labelBarcodeGeometry("tsq", testSku, { hasContents: false });
      const cp = codeGeometry.labelCodeType({ templateId: "tsq", requested: "barcode", settings: { defaultCodeType: "barcode" }, sku: testSku, hasContents: true });
      const cr = codeGeometry.labelCodeType({ templateId: "tsq", requested: "barcode", settings: { defaultCodeType: "barcode" }, sku: testSku, hasContents: false });
      if (cp !== cr || Math.abs(bp.barMm - br.barMm) > 0.001) {
        out.push({ sku: testSku, plannerBarMm: Number(bp.barMm.toFixed(4)), renderBarMm: Number(br.barMm.toFixed(4)), plannerCode: cp, renderCode: cr });
      }
    }
    return out;
  })(),
  t4QrSettingsPanelVsRender: {
    qrSettingsPanelNoHasContentsModuleMm: Number(t4CaseVpWithout.moduleMm.toFixed(4)),
    actualWithContentsModuleMm: Number(t4CaseVpWith.moduleMm.toFixed(4)),
    qrSettingsPanelPadMm: tokens.labelPadMm(tokens.layoutTemplate("t4"), false),
    actualPadMm: tokens.labelPadMm(tokens.layoutTemplate("t4"), true),
  },
};

// 2d. custom-url invalid/empty & showQr: false in planJob
const invalidCustomUrlPlan = jobPlanner.planJob(
  [{ item: syntheticItems.validProductItem, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr", qrConfig: { version: 2, mode: "custom-url", customUrl: "javascript:alert(1)", showQr: true } } }],
  { paperSize: "A4" }
);
const emptyCustomUrlPlan = jobPlanner.planJob(
  [{ item: syntheticItems.validProductItem, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr", qrConfig: { version: 2, mode: "custom-url", customUrl: "", showQr: true } } }],
  { paperSize: "A4" }
);
const showQrFalsePlan = jobPlanner.planJob(
  [{ item: syntheticItems.validProductItem, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr", qrConfig: { version: 2, mode: "custom-url", customUrl: "", showQr: false } } }],
  { paperSize: "A4" }
);

// 2e. Demo item URLs & onUpdateProductUrl mismatch
const urlFieldAudit = {
  demoItemQrUrlResolvedDualPurpose: qrIdentity.resolveQrPayload({ item: syntheticItems.demoItem, templateId: "t3", qrConfig: { mode: "dual-purpose" } }),
  demoItemQrUrlLegacyContent: tokens.labelQrContent(syntheticItems.demoItem, "t3"),
  validProductItemDualPurpose: qrIdentity.resolveQrPayload({ item: syntheticItems.validProductItem, templateId: "t3", qrConfig: { mode: "dual-purpose" } }),
  savedProductUrlFieldMismatch: qrIdentity.resolveQrPayload({
    item: { id: "u1", sku: "CAM-FX3-01", name: "FX3", product_url: "https://babinrentals.com/products/sony-fx3", public_url: "https://babinrentals.com/products/sony-fx3" },
    templateId: "t3",
    qrConfig: { mode: "dual-purpose" },
  }),
  tokenUrlStillBuiltDirectly: dualTokenUrl,
  parseDemoTokenUrl: qrIdentity.parseQrPayload(dualTokenUrl),
  parseProductUrl: qrIdentity.parseQrPayload("https://babinrentals.com/products/sony-fx3?sku=CAM-FX3-01"),
  parseEquipmentUrl: qrIdentity.parseQrPayload("https://babinrentals.com/equipment/sony-fx3?sku=CAM-FX3-01"),
  parseJavascriptUrl: qrIdentity.parseQrPayload("javascript:alert(1)"),
  parseDataUrl: qrIdentity.parseQrPayload("data:text/html,<script>alert(1)</script>"),
  parseLookalikeHost: qrIdentity.parseQrPayload("https://babinrentals.com.evil.com/e/7Kp4mN9xQ2aB"),
  parseHttpDowngrade: qrIdentity.parseQrPayload("http://babinrentals.com/e/7Kp4mN9xQ2aB"),
  parseCredsUrl: qrIdentity.parseQrPayload("https://user:pass@babinrentals.com/e/7Kp4mN9xQ2aB"),
  validatePunycodeBase: qrIdentity.validateQrBaseUrl("https://xn--babnrentals-xbb.com"),
  validateCustomHttp: qrIdentity.validateCustomQrUrl("http://example.com/a"),
  validateCustomJs: qrIdentity.validateCustomQrUrl("javascript:alert(1)"),
  validateCustomLocalhost: qrIdentity.validateCustomQrUrl("https://localhost:3000/test"),
};

// ---------------------------------------------------------------------------
// 3. Code 128 Barcode Audit
// ---------------------------------------------------------------------------
const barcodeSkus = ["FX3", "FX3-01", "CAM-FX3-01", "LNS-SIG-2470", "LGT-APU-600D-PRO-01", "VERY-LONG-RENTAL-SKU-2026-01", "CAM-FX3–01"];
const barcodeRows = [];
for (const tid of tokens.TEMPLATE_IDS) {
  const t = tokens.layoutTemplate(tid);
  for (const sku of barcodeSkus) {
    const cleanVal = codeGeometry.barcodeValue(sku);
    const geom = codeGeometry.labelBarcodeGeometry(tid, sku, { hasContents: tid === "t4", logoHidden: false });
    const geomNoLogo = codeGeometry.labelBarcodeGeometry(tid, sku, { hasContents: tid === "t4", logoHidden: true });
    const codeSmallOff = codeGeometry.labelCodeType({ templateId: tid, requested: "barcode", settings: { defaultCodeType: "barcode", codeOnSmallLabels: false }, sku });
    const codeSmallOn = codeGeometry.labelCodeType({ templateId: tid, requested: "barcode", settings: { defaultCodeType: "barcode", codeOnSmallLabels: true }, sku });
    const tooThin = codeGeometry.barcodeTooThin(tid, sku, { hasContents: tid === "t4", logoHidden: false });

    let decoded = null;
    let decodeOk = false;
    let decodeErr = null;
    if (cleanVal) {
      try {
        const target = {};
        JsBarcode(target, cleanVal, { format: "CODE128", margin: 0, displayValue: false });
        const bin = target.encodings.map((e) => e.data).join("");
        const d = codeDecode.decodeCode128Binary(bin);
        decoded = d.text;
        decodeOk = d.text === cleanVal && d.checksumOk;
      } catch (e) {
        decodeErr = e.message;
      }
    }
    barcodeRows.push({
      templateId: tid,
      size: t.size,
      sku,
      encodedValue: cleanVal,
      strippedNonAscii: cleanVal !== sku,
      decoded,
      decodeOk,
      decodeErr,
      modulesWithQuiet: geom?.modules ?? null,
      barMm: geom ? Number(geom.barMm.toFixed(4)) : null,
      barMmNoLogo: geomNoLogo ? Number(geomNoLogo.barMm.toFixed(4)) : null,
      quietMm: geom ? Number(geom.quietMm.toFixed(3)) : null,
      widthMm: geom ? Number(geom.widthMm.toFixed(3)) : null,
      tooThin025: tooThin,
      resolvedCodeSmallOff: codeSmallOff,
      resolvedCodeSmallOn: codeSmallOn,
    });
  }
}

// ---------------------------------------------------------------------------
// 4. Mixed-size Sheet Packing, Reuse, Cutter, HP-GL & SVG Round-Trip
// ---------------------------------------------------------------------------
const mixedQueue = [
  { item: { id: "m1", sku: "CAM-FX3-01", name: "Sony FX3 Body", category: "Camera" }, templateId: "t3", qty: 3, options: { theme: "light", codeType: "qr" } },
  { item: { id: "m2", sku: "LNS-SIG-2470", name: "Sigma 24-70mm f/2.8", category: "Lens" }, templateId: "t2x", qty: 4, options: { theme: "warning", codeType: "qr" } },
  { item: { id: "m3", sku: "CAB-HDMI-10M", name: "HDMI Cable 10m", category: "Cable", cableLength: "10m" }, templateId: "tc", qty: 3, options: { theme: "light", codeType: "qr" } },
  { item: { id: "m4", sku: "CASE-PEL-1510", name: "Pelican 1510", category: "Case", contents: "1x FX3\n2x Lenses" }, templateId: "t4", qty: 2, options: { theme: "dark", codeType: "qr" } },
  { item: { id: "m5", sku: "ACC-CAP-01", name: "Lens Cap", category: "Accessories" }, templateId: "t1", qty: 4, options: { theme: "light", codeType: "qr" } },
  { item: { id: "m6", sku: "BAT-VM-99", name: "V-Mount 99Wh", category: "Battery" }, templateId: "t2m", qty: 2, options: { theme: "light", codeType: "qr" } },
  { item: { id: "m7", sku: "SQ-DRAW-01", name: "Drawer Tag", category: "Other" }, templateId: "tsq", qty: 2, options: { theme: "light", codeType: "qr" } },
];

const settingsWithSmall = { ...tokens.DEFAULT_SETTINGS, codeOnSmallLabels: true };
const cutter = cutterUtils.cutterSpacing(settingsWithSmall);
const cutterProfile = { ...cutterUtils.DEFAULT_CUTTER_PROFILE, scaleX: 1.002, scaleY: 0.998, offsetX: 0.3, offsetY: -0.2, overcutMm: 1 };

function verifyPlanGeometry(plan, label, { cutterOn = false, keepClear = [], usedAreas = [] } = {}) {
  const overlaps = [];
  const offPage = [];
  const inKeepClear = [];
  const inUsed = [];
  const eps = 1e-6;
  const ov = (a, b) => a.x < b.x + b.w - eps && b.x < a.x + a.w - eps && a.y < b.y + b.h - eps && b.y < a.y + a.h - eps;

  plan.pages.forEach((p, pi) => {
    p.items.forEach((a, ai) => {
      if (plan.paperSize !== "Roll") {
        if (a.x < -eps || a.y < -eps || a.x + a.w > plan.pageW + eps || a.y + a.h > plan.pageH + eps) {
          offPage.push({ page: pi + 1, sku: a.entry.sku, x: a.x, y: a.y, w: a.w, h: a.h });
        }
        if (keepClear.some((kc) => ov(a, kc))) inKeepClear.push({ page: pi + 1, sku: a.entry.sku });
        if (pi === 0 && usedAreas.some((u) => ov(a, u))) inUsed.push({ page: pi + 1, sku: a.entry.sku });
      }
      for (let bi = ai + 1; bi < p.items.length; bi++) {
        const b = p.items[bi];
        if (ov(a, b)) overlaps.push({ page: pi + 1, a: a.entry.sku, b: b.entry.sku });
      }
    });
  });

  let cutRoundTrip = null;
  if (cutterOn && plan.ok && plan.paperSize !== "Roll") {
    const cuts = jobBundle.cutFilesFor(plan, { corner: cutterProfile.corner, profile: cutterProfile, revision: 1 });
    const sheets = jobBundle.planSheets(plan);
    const details = [];
    for (let i = 0; i < cuts.length; i++) {
      const c = cuts[i];
      const sh = sheets[i];
      const svgPaths = jobBundle.svgCutPaths(c.svg.text);
      const pltPaths = jobBundle.pltCutPaths(c.plt.text, sh, jobBundle.cutterSettingsOf(cutterProfile.corner, cutterProfile));
      let maxSvgErrMm = 0;
      let maxPltErrMm = 0;
      sh.placements.forEach((pl, pi) => {
        const expSvg = jobBundle.expectedCutPath(pl, 0);
        const expPlt = jobBundle.expectedCutPath(pl, cutterProfile.overcutMm);
        const gotSvg = svgPaths[pi];
        const gotPlt = pltPaths.find((cand) => cand.length === expPlt.length && cand.every((pt, k) => Math.abs(pt.x - expPlt[k].x) <= jobBundle.PLT_MM_TOLERANCE && Math.abs(pt.y - expPlt[k].y) <= jobBundle.PLT_MM_TOLERANCE));
        if (gotSvg && gotSvg.length === expSvg.length) {
          for (let k = 0; k < expSvg.length; k++) {
            maxSvgErrMm = Math.max(maxSvgErrMm, Math.abs(gotSvg[k].x - expSvg[k].x), Math.abs(gotSvg[k].y - expSvg[k].y));
          }
        } else maxSvgErrMm = 999;
        if (gotPlt) {
          for (let k = 0; k < expPlt.length; k++) {
            maxPltErrMm = Math.max(maxPltErrMm, Math.abs(gotPlt[k].x - expPlt[k].x), Math.abs(gotPlt[k].y - expPlt[k].y));
          }
        } else maxPltErrMm = 999;
      });
      // Save sample cut files for A4 portrait cutter
      if (label === "A4-portrait-cutter") {
        fs.writeFileSync(path.join(OUT_DIR, c.plt.name), c.plt.text, "utf8");
        fs.writeFileSync(path.join(OUT_DIR, c.svg.name), c.svg.text, "utf8");
      }
      details.push({
        page: i + 1,
        boundsOk: c.bounds.ok,
        boundsErrors: c.bounds.errors,
        svgCount: svgPaths.length,
        pltCount: pltPaths.length,
        placements: sh.placements.length,
        maxSvgErrMm: Number(maxSvgErrMm.toFixed(5)),
        maxPltErrMm: Number(maxPltErrMm.toFixed(5)),
      });
    }
    cutRoundTrip = details;
  }

  return {
    label,
    ok: plan.ok,
    paperSize: plan.paperSize,
    orientation: plan.orientation,
    pageW: plan.pageW,
    pageH: plan.pageH,
    pages: plan.pages.length,
    placed: plan.counts.placed,
    requested: plan.counts.requested,
    unplaced: plan.counts.unplaced,
    utilization: plan.stats.utilization,
    errors: plan.errors,
    warnings: plan.warnings,
    overlaps,
    offPage,
    inKeepClear,
    inUsed,
    cutRoundTrip,
  };
}

const usedAreas = [{ x: 0, y: 0, w: 210, h: 60 }];
const plans = {
  a4Portrait: jobPlanner.planJob(mixedQueue, { paperSize: "A4", orientation: "portrait", settings: settingsWithSmall }),
  a4Landscape: jobPlanner.planJob(mixedQueue, { paperSize: "A4", orientation: "landscape", settings: settingsWithSmall }),
  a3Portrait: jobPlanner.planJob(mixedQueue, { paperSize: "A3", orientation: "portrait", settings: settingsWithSmall }),
  a3Landscape: jobPlanner.planJob(mixedQueue, { paperSize: "A3", orientation: "landscape", settings: settingsWithSmall }),
  letterPortrait: jobPlanner.planJob(mixedQueue, { paperSize: "Letter", orientation: "portrait", settings: settingsWithSmall }),
  letterLandscape: jobPlanner.planJob(mixedQueue, { paperSize: "Letter", orientation: "landscape", settings: settingsWithSmall }),
  a4PortraitCutter: jobPlanner.planJob(mixedQueue, { paperSize: "A4", orientation: "portrait", cutter, settings: settingsWithSmall }),
  a3PortraitCutter: jobPlanner.planJob(mixedQueue, { paperSize: "A3", orientation: "portrait", cutter, settings: settingsWithSmall }),
  letterPortraitCutter: jobPlanner.planJob(mixedQueue, { paperSize: "Letter", orientation: "portrait", cutter, settings: settingsWithSmall }),
  a4LandscapeCutterBlocked: jobPlanner.planJob(mixedQueue, { paperSize: "A4", orientation: "landscape", cutter, settings: settingsWithSmall }),
  a4Refeed: jobPlanner.planJob(mixedQueue, { paperSize: "A4", orientation: "portrait", reuse: { mode: "refeed", used: usedAreas, confirmedSafe: true }, settings: settingsWithSmall }),
  a4RefeedCutterOverlap: jobPlanner.planJob(mixedQueue, { paperSize: "A4", orientation: "portrait", cutter, reuse: { mode: "refeed", used: [{ x: 0, y: 0, w: 20, h: 20 }], confirmedSafe: true }, settings: settingsWithSmall }),
  a4TrimmedWide: jobPlanner.planJob([{ item: { id: "t1", sku: "CAM-01", name: "Cam" }, templateId: "t3", qty: 2, options: { theme: "light", codeType: "qr" } }], { paperSize: "A4", reuse: { mode: "trimmed", pageW: 160, pageH: 100, confirmedSafe: true }, settings: settingsWithSmall }),
  a4TrimmedCutterBlocked: jobPlanner.planJob([{ item: { id: "t1", sku: "CAM-01", name: "Cam" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr" } }], { paperSize: "A4", cutter, reuse: { mode: "trimmed", pageW: 120, pageH: 150, confirmedSafe: true }, settings: settingsWithSmall }),
  roundCutterBlocked: jobPlanner.planJob([{ item: { id: "r1", sku: "RND-01", name: "Round" }, templateId: "tcr", qty: 1, options: { theme: "light", codeType: "qr" } }], { paperSize: "A4", cutter, settings: settingsWithSmall }),
  customBlockedProd: jobPlanner.planJob([{ item: { id: "c1", sku: "CST-01", name: "Custom" }, templateId: customTemplate.customTemplateId({ shape: "rect", w: 60, h: 30, radius: 0 }), qty: 1, options: { theme: "light", codeType: "qr" } }], { paperSize: "A4", settings: settingsWithSmall }),
  customAllowedProof: jobPlanner.planJob([{ item: { id: "c1", sku: "CST-01", name: "Custom" }, templateId: customTemplate.customTemplateId({ shape: "rect", w: 60, h: 30, radius: 0 }), qty: 1, options: { theme: "light", codeType: "qr" } }], { paperSize: "A4", customGeometryProof: true, settings: settingsWithSmall }),
  mixedRoll: jobPlanner.planJob([
    { item: { id: "mr1", sku: "MICRO-01", name: "Cap", category: "Accessories" }, templateId: "t1", qty: 1, options: { theme: "light", codeType: "qr" } },
    { item: { id: "mr2", sku: "LENS-01", name: "Lens", category: "Lens" }, templateId: "t2x", qty: 1, options: { theme: "light", codeType: "qr" } },
    { item: { id: "mr3", sku: "CAM-01", name: "Cam", category: "Camera" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr" } },
    { item: { id: "mr4", sku: "CASE-01", name: "Case", category: "Case" }, templateId: "t4", qty: 1, options: { theme: "light", codeType: "qr" } },
    { item: { id: "mr5", sku: "CAB-01", name: "Cable", category: "Cable" }, templateId: "tc", qty: 1, options: { theme: "light", codeType: "qr" } },
  ], { paperSize: "Roll", settings: settingsWithSmall }),
  rollLanes2: jobPlanner.planJob(
    [{ item: { id: "rl1", sku: "LANE-01", name: "Lane Label", category: "Lens" }, templateId: "t2x", qty: 3, options: { theme: "light", codeType: "qr" } }],
    {
      paperSize: "Roll",
      media: { id: "m-2lane", name: "51x25 2-across", family: "thermal", paper: "Roll", geometry: "die_cut", rollWidthMm: 51, labelLengthMm: 25, lanes: 2, laneGapMm: 2, dpi: 203, version: 1 },
      settings: settingsWithSmall,
    }
  ),
};

const packingResults = {
  a4Portrait: verifyPlanGeometry(plans.a4Portrait, "A4-portrait"),
  a4Landscape: verifyPlanGeometry(plans.a4Landscape, "A4-landscape"),
  a3Portrait: verifyPlanGeometry(plans.a3Portrait, "A3-portrait"),
  a3Landscape: verifyPlanGeometry(plans.a3Landscape, "A3-landscape"),
  letterPortrait: verifyPlanGeometry(plans.letterPortrait, "Letter-portrait"),
  letterLandscape: verifyPlanGeometry(plans.letterLandscape, "Letter-landscape"),
  a4PortraitCutter: verifyPlanGeometry(plans.a4PortraitCutter, "A4-portrait-cutter", { cutterOn: true, keepClear: cutterUtils.cutterKeepClear(210, 297, cutter.bleed) }),
  a3PortraitCutter: verifyPlanGeometry(plans.a3PortraitCutter, "A3-portrait-cutter", { cutterOn: true, keepClear: cutterUtils.cutterKeepClear(297, 420, cutter.bleed) }),
  letterPortraitCutter: verifyPlanGeometry(plans.letterPortraitCutter, "Letter-portrait-cutter", { cutterOn: true, keepClear: cutterUtils.cutterKeepClear(215.9, 279.4, cutter.bleed) }),
  a4LandscapeCutterBlocked: verifyPlanGeometry(plans.a4LandscapeCutterBlocked, "A4-landscape-cutter-blocked"),
  a4Refeed: verifyPlanGeometry(plans.a4Refeed, "A4-refeed", { usedAreas }),
  a4RefeedCutterOverlap: verifyPlanGeometry(plans.a4RefeedCutterOverlap, "A4-refeed-cutter-overlap"),
  a4TrimmedWide: verifyPlanGeometry(plans.a4TrimmedWide, "A4-trimmed-wide"),
  a4TrimmedCutterBlocked: verifyPlanGeometry(plans.a4TrimmedCutterBlocked, "A4-trimmed-cutter-blocked"),
  roundCutterBlocked: verifyPlanGeometry(plans.roundCutterBlocked, "round-cutter-blocked"),
  customBlockedProd: verifyPlanGeometry(plans.customBlockedProd, "custom-blocked-prod"),
  customAllowedProof: verifyPlanGeometry(plans.customAllowedProof, "custom-allowed-proof"),
  mixedRoll: verifyPlanGeometry(plans.mixedRoll, "mixed-roll"),
  rollLanes2: verifyPlanGeometry(plans.rollLanes2, "roll-lanes-2"),
};

// Also save a plan JSON for the Chromium PDF script to build exact HTML & verify bundles
fs.writeFileSync(
  path.join(OUT_DIR, "plans-for-pdf.json"),
  JSON.stringify(
    {
      a4Portrait: plans.a4Portrait,
      a4Landscape: plans.a4Landscape,
      a3Portrait: plans.a3Portrait,
      letterPortrait: plans.letterPortrait,
      a4PortraitCutter: plans.a4PortraitCutter,
      mixedRoll: plans.mixedRoll,
      rollLanes2: plans.rollLanes2,
      cutterProfile,
      cutter,
    },
    null,
    2
  )
);

// ---------------------------------------------------------------------------
// 5. Job History State Machine + Media/Calibration Save Error Handling
// ---------------------------------------------------------------------------
const histPlan = jobPlanner.planJob(
  [{ item: { id: "h1", sku: "CAM-H1-01", name: "Cam H1" }, templateId: "t3", qty: 2, sequenceConfig: { enabled: true }, options: { theme: "light", codeType: "qr" } }],
  { paperSize: "A4", cutter }
);
const histKeys = jobHistory.labelKeysOfPlan(histPlan).keys;
const histCtx = {
  plan: histPlan,
  geometryHash: jobBundle.bundleGeometryHash(histPlan, { cutterOn: true, corner: "bottom-right", profile: cutterProfile }),
  settingsHash: jobBundle.sha256Hex("{}"),
  queue: [{ item: { id: "h1", sku: "CAM-H1-01", name: "Cam H1" }, templateId: "t3", qty: 2, sequenceConfig: { enabled: true }, options: { theme: "light", codeType: "qr" } }],
  cutter: true,
  parentJobId: null,
  profiles: { printer: null, cutter: null },
  keys: histKeys,
  allowLocalRepeat: true,
};

const runHistoryTrace = () => {
  let events = [];
  const log = [];
  const step = (name, fn) => {
    const view = jobHistory.deriveHistory(events);
    const made = fn(view, events);
    if (made.errors?.length) {
      log.push({ name, ok: false, error: made.errors[0] });
      return null;
    }
    const app = jobHistory.appendHistoryEvents(events, made.drafts);
    if (!app.ok) {
      log.push({ name, ok: false, error: app.errors[0] });
      return null;
    }
    events = app.events;
    const after = jobHistory.deriveHistory(events);
    log.push({ name, ok: true, stages: after.jobs.map((j) => ({ jobId: j.jobId, stage: j.stage, counts: j.counts })) });
    return made.result ?? true;
  };

  // Premature printed before submitted
  const badPre = jobHistory.appendHistoryEvent(events, { type: "printed", jobId: histPlan.jobId, revisionId: "ev-missing", labels: histKeys });
  log.push({ name: "reject_printed_without_revision", ok: !badPre.ok, error: badPre.errors[0] });

  // Submit 1
  const sub1 = step("submit_1", (v) => jobHistoryActions.printDrafts(v, histCtx));
  // Cancel 1
  step("cancel_1", () => jobHistoryActions.printEndDrafts(histPlan.jobId, sub1.revisionId, sub1.keys, "print_cancelled"));
  // Submit 2
  const sub2 = step("submit_2", (v) => jobHistoryActions.printDrafts(v, histCtx));
  // Fail 2
  step("fail_2", () => jobHistoryActions.printEndDrafts(histPlan.jobId, sub2.revisionId, sub2.keys, "print_failed"));
  // Submit 3
  const sub3 = step("submit_3", (v) => jobHistoryActions.printDrafts(v, histCtx));
  // Confirm printed
  step("confirm_printed", (v) => jobHistoryActions.resultDrafts(v, "printed", sub3.keys));
  // Double confirm printed rejected
  const dupPrint = jobHistory.appendHistoryEvent(events, { type: "printed", jobId: histPlan.jobId, revisionId: sub3.revisionId, labels: sub3.keys });
  log.push({ name: "reject_double_printed", ok: !dupPrint.ok, error: dupPrint.errors[0] });
  // Cut confirmed
  step("cut_confirmed", (v) => jobHistoryActions.stepDrafts(v, histPlan.jobId, "cut_confirmed"));
  // Verified
  step("verified", (v) => jobHistoryActions.stepDrafts(v, histPlan.jobId, "verified"));
  // Applied
  step("applied", (v) => jobHistoryActions.stepDrafts(v, histPlan.jobId, "applied"));
  // Reprint without reason rejected
  const repNoReason = jobHistoryActions.reprintRequest(jobHistory.deriveHistory(events), events, histPlan.jobId, [histKeys[0]], "  ");
  log.push({ name: "reject_reprint_no_reason", ok: Boolean(repNoReason.errors?.length), error: repNoReason.errors?.[0] });
  // Reprint 1 label with reason
  const rep = step("reprint_request_one", (v, ev) => jobHistoryActions.reprintRequest(v, ev, histPlan.jobId, [histKeys[0]], "smudged"));
  const repEntry = rep.queue[0];
  const repPlan = jobPlanner.planJob(rep.queue, { paperSize: "A4", cutter, jobId: rep.reprintJobId });
  const repKeys = jobHistory.labelKeysOfPlan(repPlan).keys;
  const repCtx = {
    plan: repPlan,
    geometryHash: jobBundle.bundleGeometryHash(repPlan, { cutterOn: true, corner: "bottom-right", profile: cutterProfile }),
    settingsHash: jobBundle.sha256Hex("{}"),
    queue: rep.queue,
    cutter: true,
    parentJobId: rep.parentJobId,
    profiles: { printer: null, cutter: null },
    keys: repKeys,
    allowLocalRepeat: false,
  };
  const repSub = step("reprint_submit", (v) => jobHistoryActions.printDrafts(v, repCtx));
  step("reprint_confirm_printed", (v) => jobHistoryActions.resultDrafts(v, "printed", repSub.keys));
  // Test cut_confirmed blocked on job with cutter: false
  const noCutPlan = jobPlanner.planJob([{ item: { id: "nc", sku: "NC-01", name: "NoCut" }, templateId: "t3", qty: 1 }], { paperSize: "A4" });
  const noCutKeys = jobHistory.labelKeysOfPlan(noCutPlan).keys;
  const noCutCtx = { plan: noCutPlan, geometryHash: jobBundle.bundleGeometryHash(noCutPlan), settingsHash: jobBundle.sha256Hex("{}"), queue: [{ item: { id: "nc", sku: "NC-01", name: "NoCut" }, templateId: "t3", qty: 1 }], cutter: false, parentJobId: null, profiles: { printer: null, cutter: null }, keys: noCutKeys, allowLocalRepeat: true };
  step("no_cut_submit", (v) => jobHistoryActions.printDrafts(v, noCutCtx));
  step("no_cut_printed", (v) => jobHistoryActions.resultDrafts(v, "printed", noCutKeys));
  step("reject_cut_on_no_cutter_job", (v) => jobHistoryActions.stepDrafts(v, noCutPlan.jobId, "cut_confirmed"));
  return {
    trace: log,
    reprintPreservation: {
      originalKey: histKeys[0],
      reprintJobId: rep.reprintJobId,
      parentJobId: rep.parentJobId,
      copyOffset: repEntry.copyOffset,
      numberedOverride: repEntry.numberedOverride,
      reprintPlanKeys: repKeys,
      preservedExactKey: repKeys[0] === histKeys[0],
    },
  };
};

const historyAudit = runHistoryTrace();

// Save error handling checks
const failingSave = async () => ({ ok: false, electronOk: null, localOk: false, error: "QuotaExceededError" });
let mediaSaveThrew = false;
let mediaSaveError = null;
try {
  await mediaProfiles.saveMediaProfiles(mediaProfiles.normalizeMediaStore(null), failingSave);
} catch (e) {
  mediaSaveThrew = true;
  mediaSaveError = e.message;
}
let printerSaveThrew = false;
let printerSaveError = null;
try {
  await calibration.savePrinterProfiles(calibration.emptyPrinterStore(), failingSave);
} catch (e) {
  printerSaveThrew = true;
  printerSaveError = e.message;
}
let cutterSaveThrew = false;
let cutterSaveError = null;
try {
  await calibration.saveCutterProfile(cutterUtils.DEFAULT_CUTTER_PROFILE, failingSave);
} catch (e) {
  cutterSaveThrew = true;
  cutterSaveError = e.message;
}

const saveErrorAudit = {
  saveMediaProfilesIgnoresFailure: !mediaSaveThrew,
  mediaSaveError,
  savePrinterProfilesThrowsOnFailure: printerSaveThrew,
  printerSaveError,
  saveCutterProfileThrowsOnFailure: cutterSaveThrew,
  cutterSaveError,
};

// Also check directPrintContext parity
const dpPlan = jobPlanner.planJob([{ item: syntheticItems.validProductItem, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr", qrConfig: { mode: "dual-purpose" } } }], { paperSize: "Roll" });
const dpCtx = directPrintHistory.directPrintContext({ plan: dpPlan, queue: [{ item: syntheticItems.validProductItem, templateId: "t3", qty: 1, options: { theme: "light", codeType: "qr", qrConfig: { mode: "dual-purpose" } } }], settings: tokens.DEFAULT_SETTINGS });

// Summary stats
const qrDecodeFailures = qrMatrixRows.filter((r) => r.decodeOk === false);
const qrSummaryByTemplateAndMode = qrMatrixRows.filter((r) => r.ec === "M" && r.theme === "light");

const results = {
  generatedAt: new Date().toISOString(),
  nodeVersion: process.version,
  mainCommit: "f621d49",
  totalQrRows: qrMatrixRows.length,
  qrDecodeFailures,
  qrSummaryCounts: {
    totalEvaluated: qrMatrixRows.filter((r) => !r.isTextOnly).length,
    decodeOk: qrMatrixRows.filter((r) => r.decodeOk === true).length,
    decodeFail: qrDecodeFailures.length,
    failSheet025: qrMatrixRows.filter((r) => r.passSheet025 === false).length,
    failRoll203_0375: qrMatrixRows.filter((r) => r.passRoll203_0375 === false).length,
    failRoll300_0254: qrMatrixRows.filter((r) => r.passRoll300_0254 === false).length,
    belowIsoQuiet4: qrMatrixRows.filter((r) => r.passIsoQuiet4 === false).length,
  },
  qrSummaryByTemplateAndMode,
  qrMatrixRows,
  parityChecks,
  hasContentsParity,
  invalidCustomUrlPlan: { ok: invalidCustomUrlPlan.ok, errors: invalidCustomUrlPlan.errors, warnings: invalidCustomUrlPlan.warnings },
  emptyCustomUrlPlan: { ok: emptyCustomUrlPlan.ok, errors: emptyCustomUrlPlan.errors, warnings: emptyCustomUrlPlan.warnings },
  showQrFalsePlan: { ok: showQrFalsePlan.ok, errors: showQrFalsePlan.errors, warnings: showQrFalsePlan.warnings },
  urlFieldAudit,
  barcodeDecodeFailures: barcodeRows.filter((b) => !b.decodeOk),
  barcodeRows,
  packingResults,
  historyAudit,
  saveErrorAudit,
  directPrintContextOk: dpCtx.ok,
};

fs.writeFileSync(path.join(OUT_DIR, "audit-results.json"), JSON.stringify(results, null, 2));

console.log("=== QR Summary ===");
console.log(JSON.stringify(results.qrSummaryCounts, null, 2));
console.log("QR decode failures:", qrDecodeFailures.length);
if (qrDecodeFailures.length) console.log(qrDecodeFailures.slice(0, 10));
console.log("=== Parity mismatches ===");
console.log("sizePreset/sideLogo mismatches:", parityChecks.length);
parityChecks.slice(0, 20).forEach((p) => console.log(JSON.stringify(p)));
console.log("=== hasContents parity ===");
console.log(JSON.stringify(hasContentsParity, null, 2));
console.log("=== custom-url plans ===");
console.log("invalidCustomUrlPlan:", JSON.stringify(results.invalidCustomUrlPlan));
console.log("emptyCustomUrlPlan:", JSON.stringify(results.emptyCustomUrlPlan));
console.log("showQrFalsePlan:", JSON.stringify(results.showQrFalsePlan));
console.log("=== URL field audit ===");
console.log(JSON.stringify(urlFieldAudit, null, 2));
console.log("=== Barcode decode failures ===", results.barcodeDecodeFailures.length);
console.log("=== Packing summary ===");
for (const [k, v] of Object.entries(packingResults)) {
  console.log(k, { ok: v.ok, pages: v.pages, placed: v.placed, unplaced: v.unplaced, overlaps: v.overlaps.length, offPage: v.offPage.length, inKeepClear: v.inKeepClear.length, inUsed: v.inUsed.length, errors: v.errors, cutRoundTrip: v.cutRoundTrip });
}
console.log("=== Save error audit ===");
console.log(JSON.stringify(saveErrorAudit, null, 2));
console.log("=== History audit ===");
console.log("reprintPreservation:", JSON.stringify(historyAudit.reprintPreservation));
console.log("trace fails (unexpected):", historyAudit.trace.filter((t) => !t.ok && !t.name.startsWith("reject_")));
