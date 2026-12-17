import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print";
const data = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "audit-results.json"), "utf8"));
const jobBundle = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/jobBundle.js")).href);
const jobPlanner = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/jobPlanner.js")).href);
const tokens = await import(pathToFileURL(path.join(MAIN_WT, "src/config/tokens.js")).href);
const codeGeometry = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/codeGeometry.js")).href);
const qrIdentity = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/qrIdentity.js")).href);

const lines = [];
const log = (s) => { lines.push(s); console.log(s); };

log("=== ALL PARITY MISMATCHES (sideLogo + sizePreset) ===");
for (const p of data.parityChecks) log(JSON.stringify(p));

log("\n=== QR MATRIX EC=M LIGHT (key modes) ===");
for (const r of data.qrMatrixRows.filter(x => x.ec === "M" && x.theme === "light" && ["sku-only", "dual-purpose-demo", "dual-purpose-product", "dual-purpose-token", "custom-url"].includes(x.mode))) {
  log(`${r.templateId}|${r.size}|${r.mode}|v${r.version}|${r.modules}mod|m=${r.marginModules}|sh=${r.sheetModuleMm}|r203=${r.roll203ModuleMm}|r300=${r.roll300ModuleMm}|qz=${r.quietModulesSheet}(tgt${r.targetQuietModules})|ok=${r.decodeOk}|shOK=${r.passSheet025}|r203OK=${r.passRoll203_0375}|r300OK=${r.passRoll300_0254}|iso4=${r.passIsoQuiet4}`);
}

log("\n=== QR DARK/WARNING DELTA SAMPLES (EC=M, sku-only & dual-purpose-token) ===");
for (const tid of ["t1", "t1l", "t2", "t2x", "t2l", "t2m", "t3", "t4", "tc", "tsq", "tcr", "tov"]) {
  for (const mode of ["sku-only", "dual-purpose-token"]) {
    const rows = data.qrMatrixRows.filter(x => x.templateId === tid && x.mode === mode && x.ec === "M");
    log(`${tid} ${mode} :: ` + rows.map(r => `${r.theme}:sh=${r.sheetModuleMm},r203=${r.roll203ModuleMm},m=${r.marginModules},qz=${r.quietModulesSheet}`).join(" | "));
  }
}

log("\n=== QR EC=L/M/Q/H (dual-purpose-token, light) ===");
for (const tid of ["t1", "t1l", "t2", "t2x", "t2l", "t2m", "t3", "t4", "tc", "tsq", "tcr", "tov"]) {
  const rows = data.qrMatrixRows.filter(x => x.templateId === tid && x.mode === "dual-purpose-token" && x.theme === "light");
  log(`${tid} :: ` + rows.map(r => `${r.ec}:v${r.version}/${r.modules},sh=${r.sheetModuleMm},r203=${r.roll203ModuleMm},r300=${r.roll300ModuleMm},qz=${r.quietModulesSheet}`).join(" | "));
}

log("\n=== BARCODE SUMMARY (key templates) ===");
for (const b of data.barcodeRows.filter(x => ["t1", "t1l", "t2", "t2x", "t2l", "t2m", "t3", "t4", "tc", "tp", "tq", "tsq", "tcr", "tov"].includes(x.templateId) && ["FX3-01", "CAM-FX3-01", "LGT-APU-600D-PRO-01", "CAM-FX3–01"].includes(x.sku))) {
  log(`${b.templateId}|${b.size}|${b.sku}->${b.encodedValue}(strip=${b.strippedNonAscii})|bar=${b.barMm}mm|w=${b.widthMm}mm|thin=${b.tooThin025}|resOff=${b.resolvedCodeSmallOff}|resOn=${b.resolvedCodeSmallOn}|ok=${b.decodeOk}`);
}

log("\n=== NON-ASCII BARCODE IN PLANNER ===");
const nonAsciiPlan = jobPlanner.planJob([{ item: { id: "na", sku: "CAM-FX3–01", name: "En-dash SKU" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "barcode" } }], { paperSize: "A4", settings: { ...tokens.DEFAULT_SETTINGS, defaultCodeType: "barcode" } });
log(JSON.stringify({ ok: nonAsciiPlan.ok, errors: nonAsciiPlan.errors, warnings: nonAsciiPlan.warnings }));

log("\n=== BARCODE ON EMPTY AFTER STRIP (e.g. '—–') ===");
const allNonAsciiPlan = jobPlanner.planJob([{ item: { id: "na2", sku: "—–", name: "Unicode only SKU" }, templateId: "t3", qty: 1, options: { theme: "light", codeType: "barcode" } }], { paperSize: "A4", settings: { ...tokens.DEFAULT_SETTINGS, defaultCodeType: "barcode" } });
log(JSON.stringify({ ok: allNonAsciiPlan.ok, errors: allNonAsciiPlan.errors, warnings: allNonAsciiPlan.warnings, code: codeGeometry.labelCodeType({ templateId: "t3", requested: "barcode", settings: { defaultCodeType: "barcode" }, sku: "—–" }), barGeom: codeGeometry.labelBarcodeGeometry("t3", "—–") }));

log("\n=== parsePltPaths security checks ===");
for (const sample of ["IN;\nPA;\nLBhello;\n", "IN;\nPA;\nVS10;\n", "IN;\nPA;\nPU1.5,2;\n"]) {
  try { jobBundle.parsePltPaths(sample); log("ALLOWED (BAD): " + sample.trim()); }
  catch (e) { log("REJECTED (OK): " + e.message); }
}

log("\n=== Verify trimmed wide piece 160x100 vs 100x160 ===");
log("160x100: " + JSON.stringify(jobPlanner.checkReuse({ mode: "trimmed", pageW: 160, pageH: 100, confirmedSafe: true }, { pageW: 210, pageH: 297, cutterOn: false })));
log("100x160: " + JSON.stringify(jobPlanner.checkReuse({ mode: "trimmed", pageW: 100, pageH: 160, confirmedSafe: true }, { pageW: 210, pageH: 297, cutterOn: false })));

log("\n=== Verify 2-page A4 sheet packing (t4 x20) ===");
const bigQ = [{ item: { id: "b1", sku: "CAM-BIG-01", name: "Big Cam" }, templateId: "t4", qty: 20, options: { theme: "light", codeType: "qr" } }];
const bigPlan = jobPlanner.planJob(bigQ, { paperSize: "A4", settings: tokens.DEFAULT_SETTINGS });
log(JSON.stringify({ ok: bigPlan.ok, pages: bigPlan.pages.length, perPage: bigPlan.pages.map(p => p.items.length), placed: bigPlan.counts.placed }));

log("\n=== Side-logo t2x/t2l/t2m/t3 rollDpi=300 vs 203 vs settings A4 ===");
for (const tid of codeGeometry.SIDE_LOGO_TEMPLATE_IDS) {
  const payload = "https://babinrentals.com/products/sony-fx3-cinema-camera?sku=CAM-FX3-01";
  const a4 = codeGeometry.sideLogoQrGeometry(tid, payload, { theme: "light", paperSize: "A4", rollDpi: 203 });
  const r203 = codeGeometry.sideLogoQrGeometry(tid, payload, { theme: "light", paperSize: "Roll", rollDpi: 203 });
  const r300 = codeGeometry.sideLogoQrGeometry(tid, payload, { theme: "light", paperSize: "Roll", rollDpi: 300 });
  log(`${tid}: A4(outer=${a4.outerMm},mod=${a4.moduleMm.toFixed(4)},safe=${a4.safe}) | R203(outer=${r203.outerMm},mod=${r203.moduleMm.toFixed(4)},safe=${r203.safe}) | R300(outer=${r300.outerMm},mod=${r300.moduleMm.toFixed(4)},safe=${r300.safe})`);
}

log("\n=== t1/t1l/t2/tcr/tov planJob Roll 203 dpi warnings for dual-purpose token ===");
for (const tid of ["t1", "t1l", "t2", "tcr", "tov", "tc", "t2x", "t3", "t4"]) {
  const p = jobPlanner.planJob(
    [{ item: { id: "x", sku: "CAM-FX3-01", name: "FX3", qr_url: "https://babinrentals.com/products/sony-fx3-cinema-camera" }, templateId: tid, qty: 1, options: { theme: "light", codeType: "qr", qrConfig: { version: 2, mode: "dual-purpose", errorCorrectionLevel: "M", sizePreset: "auto", showQr: true } } }],
    { paperSize: "Roll", settings: { ...tokens.DEFAULT_SETTINGS, codeOnSmallLabels: true } }
  );
  log(`${tid}: ok=${p.ok} warnings=${JSON.stringify(p.warnings)}`);
}

log("\n=== verify custom templates blocked in queueAdd ===");
const queueAdd = await import(pathToFileURL(path.join(MAIN_WT, "src/utils/queueAdd.js")).href);
try {
  queueAdd.addToQueue([], { item: { id: "c", sku: "C-1", name: "Custom" }, templateId: "custom-rect-600-300-0", count: 1, sequenceConfig: { enabled: false }, options: {} });
  log("ALLOWED (BAD)");
} catch (e) {
  log("queueAdd blocked custom: " + e.message);
}

log("\n=== verify jobHistory trace details ===");
for (const t of data.historyAudit.trace) {
  log(`${t.name}: ok=${t.ok} ${t.error ? "err=" + t.error : JSON.stringify(t.stages)}`);
}

fs.writeFileSync(path.join(OUT_DIR, "audit-summary.txt"), lines.join("\n"), "utf8");
