#!/usr/bin/env node
// Selects Playwright test files for CI.
// - Full suite for main, ready PRs, integration and release candidates, and whenever the change set is unknown.
// - Intermediate draft PRs: the core specs plus the specs for the areas that changed. Any other change, including a
//   source module that no area covers, runs the full suite, so an unmapped module never narrows the run.
// The change set is taken from STICKER_E2E_BASE (the main head before the push), or origin/main when that is unset.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const E2E_DIR = "tests-e2e";
const CORE_SPECS = ["tests-e2e/smoke.spec.js", "tests-e2e/win-finish.spec.js"];

// Changes that always need the full suite.
const FULL_TRIGGERS = [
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

// Documentation cannot change application behaviour.
const DOCUMENTATION = [/^docs\//, /\.md$/i];

const AREA_MAP = [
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

const isSpecFile = (file) => file.startsWith(`${E2E_DIR}/`) && file.endsWith(".spec.js");

// Pure selection rule. `changed` is the list of changed files, or null when the diff is unknown.
// `allSpecs` is every spec file, sorted; `exists` says whether a path is one of them.
export function selectSpecs({ scope, changed, allSpecs, exists }) {
  if (scope !== "affected") return [...allSpecs];
  if (changed === null || changed.length === 0) return [...allSpecs];
  if (changed.some((file) => FULL_TRIGGERS.some((re) => re.test(file)))) return [...allSpecs];

  const selected = new Set(CORE_SPECS);
  for (const file of changed) {
    if (isSpecFile(file)) {
      if (exists(file)) selected.add(file);
      continue;
    }
    if (DOCUMENTATION.some((re) => re.test(file))) continue;
    const areas = AREA_MAP.filter(([re]) => re.test(file));
    if (areas.length === 0) return [...allSpecs]; // not covered by any area: never narrow the run
    for (const [, specs] of areas) {
      for (const spec of specs) {
        if (exists(spec)) selected.add(spec);
      }
    }
  }
  return [...selected].sort();
}

function listSpecs() {
  return fs
    .readdirSync(E2E_DIR)
    .filter((f) => f.endsWith(".spec.js"))
    .sort()
    .map((f) => path.posix.join(E2E_DIR, f));
}

function splitLines(out) {
  return out.split(/\r?\n/).filter(Boolean);
}

function gitDiffNames(range) {
  return execFileSync("git", ["diff", "--name-only", ...range], { encoding: "utf8", stdio: "pipe" });
}

// Files changed since `baseRef`, or null when no usable diff exists (the caller then runs everything). A three-dot
// diff compares from the common ancestor; a shallow checkout may not have one, so fall back to comparing the two
// commits directly (the same files for a push, since the earlier head is an ancestor).
export function changedFilesSince(baseRef, runGit = gitDiffNames) {
  try {
    return splitLines(runGit([`${baseRef}...HEAD`]));
  } catch {
    try {
      return splitLines(runGit([baseRef, "HEAD"]));
    } catch {
      return null;
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const scope = process.env.STICKER_E2E_SCOPE || "full";
  const allSpecs = listSpecs();
  const baseRef = process.env.STICKER_E2E_BASE || "origin/main";
  const changed = scope === "affected" ? changedFilesSince(baseRef) : null;
  const selected = selectSpecs({ scope, changed, allSpecs, exists: (file) => fs.existsSync(file) });
  process.stdout.write(selected.join(" "));
}
