#!/usr/bin/env node
// Selects Playwright test files for CI. STICKER_E2E_SCOPE=full runs every spec (manual full_browser runs, or a
// push whose earlier main head cannot be found); otherwise the specs for the areas changed since
// STICKER_E2E_BASE (the main head before the push), plus core smoke. Anything it cannot work out runs everything.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const E2E_DIR = "tests-e2e";
const allSpecs = fs
  .readdirSync(E2E_DIR)
  .filter((f) => f.endsWith(".spec.js"))
  .sort()
  .map((f) => path.posix.join(E2E_DIR, f));

const scope = process.env.STICKER_E2E_SCOPE || "full";
if (scope === "full") {
  process.stdout.write(allSpecs.join(" "));
  process.exit(0);
}

let changed = [];
try {
  const baseRef = process.env.STICKER_E2E_BASE || "origin/main";
  // Three dots compare from the common ancestor; a shallow checkout may not have one, so fall back to comparing
  // the two commits directly (the same files for a push, since the earlier head is an ancestor).
  let out;
  try {
    out = execFileSync("git", ["diff", "--name-only", `${baseRef}...HEAD`], { encoding: "utf8", stdio: "pipe" });
  } catch {
    out = execFileSync("git", ["diff", "--name-only", baseRef, "HEAD"], { encoding: "utf8", stdio: "pipe" });
  }
  changed = out.split(/\r?\n/).filter(Boolean);
} catch {
  process.stdout.write(allSpecs.join(" "));
  process.exit(0);
}

if (changed.length === 0) {
  process.stdout.write(allSpecs.join(" "));
  process.exit(0);
}

const fullTriggers = [
  /^package(-lock)?\.json$/,
  /^playwright\.config\.js$/,
  /^\.github\/workflows\/ci\.yml$/,
  /^BabinRentals-StickerApp\.jsx$/,
  /^main\.jsx$/,
  /^index\.html$/,
  /^src\/config\//,
  /^src\/components\/common\//,
  /^src\/components\/shell\//,
  /^src\/components\/sticker\//,
];

if (changed.some((file) => fullTriggers.some((re) => re.test(file)))) {
  process.stdout.write(allSpecs.join(" "));
  process.exit(0);
}

const selected = new Set(["tests-e2e/smoke.spec.js", "tests-e2e/win-finish.spec.js"]);

const areaMap = [
  [
    /^src\/components\/designer\/|^src\/utils\/(designer|freeDesign|qr|manual|smart|style)/i,
    [
      "tests-e2e/ui-designer.spec.js",
      "tests-e2e/designerAutosave.spec.js",
      "tests-e2e/smart-sticker-designer.spec.js",
      "tests-e2e/dual-purpose-qr.spec.js",
      "tests-e2e/manualLabels.spec.js",
      "tests-e2e/manualLabelBatch.spec.js",
      "tests-e2e/manualStickerTabs.spec.js",
    ],
  ],
  [
    /^src\/components\/import\/|^src\/utils\/(import|legacy|osUnit|rowsToImport)/i,
    [
      "tests-e2e/ui-import.spec.js",
      "tests-e2e/importCopies.spec.js",
      "tests-e2e/importPaste.spec.js",
      "tests-e2e/importPreviewRows.spec.js",
    ],
  ],
  [
    /^src\/components\/library\/|^src\/utils\/(item|unit|customTemplate)/i,
    ["tests-e2e/ui-library.spec.js", "tests-e2e/productSizeAdvisory.spec.js", "tests-e2e/serialUnits.spec.js"],
  ],
  [
    /^src\/components\/print\/|^src\/utils\/(print|jobPlanner|sheet|roll|cutter|media|labelTextLayout)/i,
    [
      "tests-e2e/ui-print.spec.js",
      "tests-e2e/sheetOrientation.spec.js",
      "tests-e2e/sheetThumbnails.spec.js",
      "tests-e2e/rollEstimate.spec.js",
      "tests-e2e/editAllEditOne.spec.js",
      "tests-e2e/directPrintHistory.spec.js",
      "tests-e2e/recordStepping.spec.js",
      "tests-e2e/customOutput.spec.js",
      "tests-e2e/previewText.spec.js",
    ],
  ],
  [
    /^src\/components\/production\/|^src\/utils\/layoutArtwork/i,
    ["tests-e2e/ui-production.spec.js", "tests-e2e/legacyGeometryProof.spec.js"],
  ],
];

for (const file of changed) {
  if (file.startsWith("tests-e2e/") && file.endsWith(".spec.js") && fs.existsSync(file)) {
    selected.add(file);
  }
  for (const [re, specs] of areaMap) {
    if (re.test(file)) {
      for (const s of specs) {
        if (fs.existsSync(s)) selected.add(s);
      }
    }
  }
}

process.stdout.write([...selected].sort().join(" "));
