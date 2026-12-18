# Domain Audit D — QR, Print Queue, Export Geometry (`QP-*`)

## Scope & Metadata

- **Audit date/time:** `2026-12-16T21:51:59+05:45` (script outputs UTC `2026-12-16T16:09Z`)
- **Primary baseline (`origin/main`):** `C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt` at commit `f621d49` (`Merge pull request #94 from babindulal7/claude/project-thread-houcl6`)
- **Draft PR #92 candidate:** `C:/Users/use/Documents/GitHub/bss-v1-1-improvements` at commit `d60d2e2` (`test(e2e): wait for the lazy print workspace before the 44 px audit`)
  - PR #92 diff vs `f621d49` touches only style/backup/designer/CI/test files (`src/utils/backupUtils.js`, `src/utils/styleTemplates.js`, `BabinRentals-StickerApp.jsx` non-print paths, etc.). None of `qrIdentity.js`, `codeGeometry.js`, `codeDecode.js`, `printUtils.ts`, `jobPlanner.js`, `jobBundle.js`, `jobHistory*.js`, `cutterUtils.js`, `calibration.ts`, `mediaProfiles.js`, `sheetPacking.js`, `multiSizeQueue.js`, `queue*.js`, `assetIdentity.js`, `src/components/print/*`, `QrCodeSvg.jsx`, `BarcodeSvg.jsx`, or `StickerRender.jsx` differ in PR #92.
- **Carried branch (read-only via `git show`):** `fix/print-queue-qty-numbering` at commit `462d1d6` (`fix(print): keep queue quantity controls visible and locked during a selection job`)
- **Runtime:** Node `v24.19.0`, Playwright (`bss-v1-1-improvements/node_modules/playwright`), Chromium `chromium-1255/chrome-win64/chrome.exe`
- **Source tree safety:** READ-ONLY against all worktrees (`git status --short` clean on both `audit-main-wt` and `bss-v1-1-improvements`). All scripts, sample outputs, and results live exclusively under `C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/qr-print/`.
- **Data:** Synthetic items only (`CAM-FX3-01`, `CASE-FX3-01`, `FX3-01`, `LGT-APU-600D-PRO-01`, etc.). No physical printer invoked; physical print, physical cut, and physical phone/USB-scanner checks are marked **`NOT RUN`**.

### Generated Evidence Files

| File | Purpose |
| --- | --- |
| `audit-qr-print.mjs` | Node script testing all 18 templates × 6 modes × 4 EC levels × 3 themes (1,152 encoded QR SVGs + 144 text-only rows), Code 128 barcodes, render/validator parity, `planJob` checks, packing, cut round-trip, history lifecycle, and save error handling |
| `summarize-audit.mjs` | Extracts summary tables, non-ASCII barcode checks, `parsePltPaths` security checks, trimmed-piece check, and side-logo roll DPI drift |
| `audit-chromium-pdf.mjs` | Launches headless Chromium 1255 with `page.pdf({ preferCSSPageSize: true, printBackground: true })`, measures PDF MediaBox mm via `pdfPageBoxes()`, checks DOM artwork coordinates, and builds/verifies job bundle ZIPs via `verifyBundle()` |
| `audit-results.json` | Full structured output (1.64 MB) including all 1,296 QR matrix rows and 98 barcode rows |
| `audit-summary.txt` | Human-readable extract of key matrix rows, parity mismatches, barcode results, and history trace |
| `pdf-geometry-results.json` | Measured Chromium PDF MediaBox dimensions, deltas, label checks, and bundle verification results |
| `plans-for-pdf.json` | Serialized `planJob` outputs consumed by `audit-chromium-pdf.mjs` |
| `babin-cut-J-20261216-xbrpol-r1-p1.plt`, `.svg` | Sample A4 portrait HP-GL and SVG cut files (20 mixed-size labels, calibrated cutter profile) |
| `sample-{a4-portrait,a4-landscape,a3-portrait,letter-portrait,a4-portrait-cutter,mixed-roll,roll-lanes-2}.html/.pdf` | Generated print HTML documents and Chromium PDFs |
| `sample-{a4-landscape,a3-portrait,letter-portrait,a4-portrait-cutter,mixed-roll,roll-lanes-2}.zip` | Generated and `verifyBundle()`-checked job bundle archives |

---

## Summary Counts by Priority

| Priority | Count | IDs |
| --- | ---: | --- |
| **P0** | 0 | — |
| **P1** | 4 | `QP-01`, `QP-02`, `QP-03`, `QP-04` |
| **P2** | 7 | `QP-05`, `QP-06`, `QP-07`, `QP-08`, `QP-09`, `QP-10`, `QP-11` |
| **P3** | 2 | `QP-12`, `QP-13` |
| **Total** | **13** | 12 on `main f621d49` (also unaffected in `PR #92 d60d2e2`); 1 specific to branch `462d1d6` (`QP-10`; `QP-09` affects both `main` and `462d1d6`) |

---

## Complete QR Decode & Geometry Table (`audit-main-wt` `f621d49`)

Overall across **1,152 non-text-only matrix evaluations** (`16` code-capable templates × `6` modes × `4` EC levels × `3` themes; plus `144` text-only `tp`/`tq` rows):
- **Software SVG decode (`codeDecode.decodeQrSvg`):** `1,152 / 1,152` **PASS** (`0` failures)
- **Sheet module threshold (`>= 0.25 mm`):** `80 / 1,152` **FAIL**
- **Roll 203 dpi module threshold (`>= 0.375 mm`):** `343 / 1,152` **FAIL**
- **Roll 300 dpi module threshold (`>= 0.254 mm`):** `86 / 1,152` **FAIL**
- **ISO/IEC 18004 quiet zone (`>= 4 modules`):** `241 / 1,152` below 4 modules (all on `h < 25 mm` labels where `codeGeometry.js:25` intentionally targets 2 modules)

*Payloads used:*
- `sku-only`: `CAM-FX3-01`
- `dual-purpose-demo`: `CAM-FX3-01` (demo `qr_url: https://babinrentals.com/items/CAM-FX3-01` rejected by `savedProductQrPayload` — see `QP-01`)
- `dual-purpose-product`: `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=CAM-FX3-01`
- `dual-purpose-token`: `https://babinrentals.com/e/7Kp4mN9xQ2aB` (from `buildDualPurposeQrUrl`)
- `website-only`: `https://babinrentals.com/products/sony-fx3-cinema-camera` (in `audit-results.json`)
- `custom-url`: `https://babinrentals.com/products/sony-fx3-cinema-camera?unit=01`

### Table 1A — All 18 Templates (`EC=M`, `light` theme, key modes)

| Template | Size | Mode | Ver (mod) | Margin | Decoded = Expected | Sheet mm | Roll 203 mm | Roll 300 mm | Quiet (tgt) | Sheet ≥0.25 | R203 ≥0.375 | R300 ≥0.254 | ISO ≥4 |
| --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | --- | --- | --- | --- | --- |
| `t1` | 32 x 10 mm | `sku-only` | v1 (21) | 2 | PASS | 0.3280 | 0.3280 | 0.3280 | 2.00 (2) | PASS | FAIL | PASS | FAIL |
| `t1` | 32 x 10 mm | `dual-purpose-demo` | v1 (21) | 2 | PASS (fallback SKU) | 0.3280 | 0.3280 | 0.3280 | 2.00 (2) | PASS | FAIL | PASS | FAIL |
| `t1` | 32 x 10 mm | `dual-purpose-product` | v5 (37) | 2 | PASS | 0.2000 | 0.2000 | 0.2000 | 2.00 (2) | FAIL | FAIL | FAIL | FAIL |
| `t1` | 32 x 10 mm | `dual-purpose-token` | v3 (29) | 2 | PASS | 0.2485 | 0.2485 | 0.2485 | 2.00 (2) | FAIL | FAIL | FAIL | FAIL |
| `t1` | 32 x 10 mm | `custom-url` | v5 (37) | 2 | PASS | 0.2000 | 0.2000 | 0.2000 | 2.00 (2) | FAIL | FAIL | FAIL | FAIL |
| `t1l` | 45 x 15 mm | `sku-only` | v1 (21) | 1 | PASS | 0.4261 | 0.4261 | 0.4261 | 2.88 (2) | PASS | PASS | PASS | FAIL |
| `t1l` | 45 x 15 mm | `dual-purpose-demo` | v1 (21) | 1 | PASS (fallback SKU) | 0.4261 | 0.4261 | 0.4261 | 2.88 (2) | PASS | PASS | PASS | FAIL |
| `t1l` | 45 x 15 mm | `dual-purpose-product` | v5 (37) | 0 | PASS | 0.2649 | 0.2649 | 0.2649 | 3.02 (2) | PASS | FAIL | PASS | FAIL |
| `t1l` | 45 x 15 mm | `dual-purpose-token` | v3 (29) | 0 | PASS | 0.3379 | 0.3379 | 0.3379 | 2.37 (2) | PASS | FAIL | PASS | FAIL |
| `t1l` | 45 x 15 mm | `custom-url` | v5 (37) | 0 | PASS | 0.2649 | 0.2649 | 0.2649 | 3.02 (2) | PASS | FAIL | PASS | FAIL |
| `t2` | 38 x 19 mm | `sku-only` | v1 (21) | 0 | PASS | 0.5448 | 0.5448 | 0.5448 | 2.20 (2) | PASS | PASS | PASS | FAIL |
| `t2` | 38 x 19 mm | `dual-purpose-demo` | v1 (21) | 0 | PASS (fallback SKU) | 0.5448 | 0.5448 | 0.5448 | 2.20 (2) | PASS | PASS | PASS | FAIL |
| `t2` | 38 x 19 mm | `dual-purpose-product` | v5 (37) | 0 | PASS | 0.3092 | 0.3092 | 0.3092 | 3.88 (2) | PASS | FAIL | PASS | FAIL |
| `t2` | 38 x 19 mm | `dual-purpose-token` | v3 (29) | 0 | PASS | 0.3945 | 0.3945 | 0.3945 | 3.04 (2) | PASS | PASS | PASS | FAIL |
| `t2` | 38 x 19 mm | `custom-url` | v5 (37) | 0 | PASS | 0.3092 | 0.3092 | 0.3092 | 3.88 (2) | PASS | FAIL | PASS | FAIL |
| `t2x` | 51 x 25 mm | `sku-only` | v1 (21) | 2 | PASS | 0.3900 | 0.3900 | 0.3900 | 5.08 (4) | PASS | PASS | PASS | PASS |
| `t2x` | 51 x 25 mm | `dual-purpose-demo` | v1 (21) | 2 | PASS (fallback SKU) | 0.3900 | 0.3900 | 0.3900 | 5.08 (4) | PASS | PASS | PASS | PASS |
| `t2x` | 51 x 25 mm | `dual-purpose-product` | v5 (37) | 0 | PASS | 0.2635 | 0.3782 | 0.2635 | 4.55 (4) | PASS | PASS | PASS | PASS |
| `t2x` | 51 x 25 mm | `dual-purpose-token` | v3 (29) | 1 | PASS | 0.3145 | 0.3790 | 0.3145 | 4.82 (4) | PASS | PASS | PASS | PASS |
| `t2x` | 51 x 25 mm | `custom-url` | v5 (37) | 0 | PASS | 0.2635 | 0.3782 | 0.2635 | 4.55 (4) | PASS | PASS | PASS | PASS |
| `t2l` | 45 x 25 mm | `sku-only` | v1 (21) | 1 | PASS | 0.3587 | 0.3804 | 0.3587 | 4.35 (4) | PASS | PASS | PASS | PASS |
| `t2l` | 45 x 25 mm | `dual-purpose-demo` | v1 (21) | 1 | PASS (fallback SKU) | 0.3587 | 0.3804 | 0.3587 | 4.35 (4) | PASS | PASS | PASS | PASS |
| `t2l` | 45 x 25 mm | `dual-purpose-product` | v5 (37) | 0 | PASS | 0.2500 | 0.3615 | 0.2568 | 4.80 (4) | PASS | FAIL | PASS | PASS |
| `t2l` | 45 x 25 mm | `dual-purpose-token` | v3 (29) | 0 | PASS | 0.2845 | 0.3790 | 0.2845 | 4.22 (4) | PASS | PASS | PASS | PASS |
| `t2l` | 45 x 25 mm | `custom-url` | v5 (37) | 0 | PASS | 0.2500 | 0.3615 | 0.2568 | 4.80 (4) | PASS | FAIL | PASS | PASS |
| `tc` | 98 x 15 mm | `sku-only` | v1 (21) | 1 | PASS | 0.4261 | 0.4261 | 0.4261 | 2.88 (2) | PASS | PASS | PASS | FAIL |
| `tc` | 98 x 15 mm | `dual-purpose-demo` | v1 (21) | 1 | PASS (fallback SKU) | 0.4261 | 0.4261 | 0.4261 | 2.88 (2) | PASS | PASS | PASS | FAIL |
| `tc` | 98 x 15 mm | `dual-purpose-product` | v5 (37) | 0 | PASS | 0.2649 | 0.2649 | 0.2649 | 3.02 (2) | PASS | FAIL | PASS | FAIL |
| `tc` | 98 x 15 mm | `dual-purpose-token` | v3 (29) | 0 | PASS | 0.3379 | 0.3379 | 0.3379 | 2.37 (2) | PASS | FAIL | PASS | FAIL |
| `tc` | 98 x 15 mm | `custom-url` | v5 (37) | 0 | PASS | 0.2649 | 0.2649 | 0.2649 | 3.02 (2) | PASS | FAIL | PASS | FAIL |
| `t2m` | 62 x 29 mm | `sku-only` | v1 (21) | 2 | PASS | 0.5000 | 0.5000 | 0.5000 | 4.40 (4) | PASS | PASS | PASS | PASS |
| `t2m` | 62 x 29 mm | `dual-purpose-demo` | v1 (21) | 2 | PASS (fallback SKU) | 0.5000 | 0.5000 | 0.5000 | 4.40 (4) | PASS | PASS | PASS | PASS |
| `t2m` | 62 x 29 mm | `dual-purpose-product` | v5 (37) | 1 | PASS | 0.3205 | 0.3782 | 0.3205 | 4.74 (4) | PASS | PASS | PASS | PASS |
| `t2m` | 62 x 29 mm | `dual-purpose-token` | v3 (29) | 2 | PASS | 0.3788 | 0.3788 | 0.3788 | 5.17 (4) | PASS | PASS | PASS | PASS |
| `t2m` | 62 x 29 mm | `custom-url` | v5 (37) | 1 | PASS | 0.3205 | 0.3782 | 0.3205 | 4.74 (4) | PASS | PASS | PASS | PASS |
| `t3` | 70 x 30 mm | `sku-only` | v1 (21) | 2 | PASS | 0.5800 | 0.5800 | 0.5800 | 4.07 (4) | PASS | PASS | PASS | PASS |
| `t3` | 70 x 30 mm | `dual-purpose-demo` | v1 (21) | 2 | PASS (fallback SKU) | 0.5800 | 0.5800 | 0.5800 | 4.07 (4) | PASS | PASS | PASS | PASS |
| `t3` | 70 x 30 mm | `dual-purpose-product` | v5 (37) | 1 | PASS | 0.3718 | 0.3782 | 0.3718 | 4.23 (4) | PASS | PASS | PASS | PASS |
| `t3` | 70 x 30 mm | `dual-purpose-token` | v3 (29) | 2 | PASS | 0.4394 | 0.4394 | 0.4394 | 4.73 (4) | PASS | PASS | PASS | PASS |
| `t3` | 70 x 30 mm | `custom-url` | v5 (37) | 1 | PASS | 0.3718 | 0.3782 | 0.3718 | 4.23 (4) | PASS | PASS | PASS | PASS |
| `t4` | 100 x 45 mm | `sku-only` | v1 (21) | 4 | PASS | 1.1724 | 1.1724 | 1.1724 | 5.02 (4) | PASS | PASS | PASS | PASS |
| `t4` | 100 x 45 mm | `dual-purpose-demo` | v1 (21) | 4 | PASS (fallback SKU) | 1.1724 | 1.1724 | 1.1724 | 5.02 (4) | PASS | PASS | PASS | PASS |
| `t4` | 100 x 45 mm | `dual-purpose-product` | v5 (37) | 3 | PASS | 0.7907 | 0.7907 | 0.7907 | 4.52 (4) | PASS | PASS | PASS | PASS |
| `t4` | 100 x 45 mm | `dual-purpose-token` | v3 (29) | 3 | PASS | 0.9714 | 0.9714 | 0.9714 | 4.24 (4) | PASS | PASS | PASS | PASS |
| `t4` | 100 x 45 mm | `custom-url` | v5 (37) | 3 | PASS | 0.7907 | 0.7907 | 0.7907 | 4.52 (4) | PASS | PASS | PASS | PASS |
| `tp` | 32 x 10 mm | all modes | — | — | N/A (text-only) | 0 | 0 | 0 | N/A | N/A | N/A | N/A | N/A |
| `tq` | 51 x 25 mm | all modes | — | — | N/A (text-only) | 0 | 0 | 0 | N/A | N/A | N/A | N/A | N/A |
| `tsq` | 40 x 40 mm | `sku-only` | v1 (21) | 2 | PASS | 0.5840 | 0.5840 | 0.5840 | 4.05 (4) | PASS | PASS | PASS | PASS |
| `tsq` | 40 x 40 mm | `dual-purpose-product` | v5 (37) | 1 | PASS | 0.3744 | 0.3744 | 0.3744 | 4.21 (4) | PASS | FAIL | PASS | PASS |
| `tsq` | 40 x 40 mm | `dual-purpose-token` | v3 (29) | 2 | PASS | 0.4424 | 0.4424 | 0.4424 | 4.71 (4) | PASS | PASS | PASS | PASS |
| `tcr` | 30 mm circle | `sku-only` | v1 (21) | 2 | PASS | 0.5520 | 0.5520 | 0.5520 | 4.17 (4) | PASS | PASS | PASS | PASS |
| `tcr` | 30 mm circle | `dual-purpose-product` | v5 (37) | 1 | PASS | 0.3538 | 0.3538 | 0.3538 | 4.39 (4) | PASS | FAIL | PASS | PASS |
| `tcr` | 30 mm circle | `dual-purpose-token` | v3 (29) | 2 | PASS | 0.4182 | 0.4182 | 0.4182 | 4.87 (4) | PASS | PASS | PASS | PASS |
| `tov` | 51 x 25 mm oval | `sku-only` | v1 (21) | 2 | PASS | 0.4400 | 0.4400 | 0.4400 | 4.73 (4) | PASS | PASS | PASS | PASS |
| `tov` | 51 x 25 mm oval | `dual-purpose-product` | v5 (37) | 0 | PASS | 0.2973 | 0.2973 | 0.2973 | 4.04 (4) | PASS | FAIL | PASS | PASS |
| `tov` | 51 x 25 mm oval | `dual-purpose-token` | v3 (29) | 1 | PASS | 0.3548 | 0.3548 | 0.3548 | 4.38 (4) | PASS | FAIL | PASS | PASS |
| `custom-rect-600-300-0` | 60 x 30 mm | `dual-purpose-product` / `token` / `sku` | v5 / v3 / v1 | 2 / 3 / 3 | PASS | 0.5366 / 0.6286 / 0.8148 | same | same | ≥4.24 | PASS | PASS | PASS | PASS |
| `custom-rounded-600-300-15` | 60 x 30 mm | `dual-purpose-product` / `token` / `sku` | v5 / v3 / v1 | 2 / 3 / 3 | PASS | 0.5366 / 0.6286 / 0.8148 | same | same | ≥4.24 | PASS | PASS | PASS | PASS |
| `custom-circle-500-500-0` | 50 mm circle | `dual-purpose-product` / `token` / `sku` | v5 / v3 / v1 | 3 / 3 / 3 | PASS | 0.5814 / 0.7143 / 0.9259 | same | same | ≥4.30 | PASS | PASS | PASS | PASS |
| `custom-oval-600-350-0` | 60 x 35 mm | `dual-purpose-product` / `token` / `sku` | v5 / v3 / v1 | 2 / 2 / 3 | PASS | 0.4049 / 0.5030 / 0.6148 | same | same | ≥4.39 | PASS | PASS | PASS | PASS |

### Table 1B — EC Level Comparison (`dual-purpose-token`, `light` theme, sheet / roll203 / roll300 mm)

| Template | EC `L` (v3/29) | EC `M` (v3/29) | EC `Q` (v4/33) | EC `H` (v5/37) |
| --- | --- | --- | --- | --- |
| `t1` | 0.2485 / 0.2485 / 0.2485 (qz 2.00) | 0.2485 / 0.2485 / 0.2485 (qz 2.00) | 0.2216 / 0.2216 / 0.2216 (qz 2.00) | 0.2000 / 0.2000 / 0.2000 (qz 2.00) |
| `t1l` / `tc` | 0.3379 / 0.3379 / 0.3379 (qz 2.37) | 0.3379 / 0.3379 / 0.3379 (qz 2.37) | 0.2970 / 0.2970 / 0.2970 (qz 2.69) | 0.2649 / 0.2649 / 0.2649 (qz 3.02) |
| `t2` | 0.3945 / 0.3945 / 0.3945 (qz 3.04) | 0.3945 / 0.3945 / 0.3945 (qz 3.04) | 0.3467 / 0.3467 / 0.3467 (qz 3.46) | 0.3092 / 0.3092 / 0.3092 (qz 3.88) |
| `t2x` | 0.3145 / 0.3790 / 0.3145 (qz 4.82) | 0.3145 / 0.3790 / 0.3145 (qz 4.82) | 0.2955 / 0.3786 / 0.2955 (qz 4.06) | 0.2635 / 0.3782 / 0.2635 (qz 4.55) |
| `t2l` | 0.2845 / 0.3790 / 0.2845 (qz 4.22) | 0.2845 / 0.3790 / 0.2845 (qz 4.22) | 0.2500 / 0.3786 / 0.2576 (qz 4.80) | 0.2500 / 0.3615 / 0.2568 (qz 4.80) |
| `t2m` | 0.3788 / 0.3788 / 0.3788 (qz 5.17) | 0.3788 / 0.3788 / 0.3788 (qz 5.17) | 0.3571 / 0.3786 / 0.3571 (qz 4.36) | 0.3205 / 0.3782 / 0.3205 (qz 4.74) |
| `t3` | 0.4394 / 0.4394 / 0.4394 (qz 4.73) | 0.4394 / 0.4394 / 0.4394 (qz 4.73) | 0.3919 / 0.3919 / 0.3919 (qz 5.06) | 0.3718 / 0.3782 / 0.3718 (qz 4.23) |
| `t4` | 0.9714 / 0.9714 / 0.9714 (qz 4.24) | 0.9714 / 0.9714 / 0.9714 (qz 4.24) | 0.8718 / 0.8718 / 0.8718 (qz 4.38) | 0.7907 / 0.7907 / 0.7907 (qz 4.52) |
| `tsq` | 0.4424 / 0.4424 / 0.4424 (qz 4.71) | 0.4424 / 0.4424 / 0.4424 (qz 4.71) | 0.3946 / 0.3946 / 0.3946 (qz 5.04) | 0.3744 / 0.3744 / 0.3744 (qz 4.21) |
| `tcr` | 0.4182 / 0.4182 / 0.4182 (qz 4.87) | 0.4182 / 0.4182 / 0.4182 (qz 4.87) | 0.3943 / 0.3943 / 0.3943 (qz 4.04) | 0.3538 / 0.3538 / 0.3538 (qz 4.39) |
| `tov` | 0.3548 / 0.3548 / 0.3548 (qz 4.38) | 0.3548 / 0.3548 / 0.3548 (qz 4.38) | 0.3143 / 0.3143 / 0.3143 (qz 4.82) | 0.2973 / 0.2973 / 0.2973 (qz 4.04) |

### Table 1C — Theme Delta Summary (`EC=M`, `light` vs `dark` vs `warning`)

On framed templates (`t1l`..`tov`), `light` and `warning` share the same white panel + 0.3 mm frame (`codeQuietZoneMm("warning", t.h)`), so `light === warning`; `dark` omits the 0.3 mm frame and uses the unframed white panel, yielding slightly larger modules (except `t3`/`tsq` `sku-only` where adding 1 extra margin module drops `moduleMm` slightly). On `t1` (`32×10 mm`), `light` uses `MICRO_EDGE_MM = 0.9` with no panel, whereas `dark` and `warning` add `0.8 mm` padding, lowering `t1` `dual-purpose-token` from `0.2485 mm` (`m=2, qz=2`) to `0.2276 mm` (`m=0, qz=3.52`). Full rows for all themes are in `audit-results.json` and `audit-summary.txt` lines 126-150.

### Table 1D — Code 128 Barcode Width & Fallback-to-QR Check

All 98 tested Code 128 symbols decoded cleanly (`0` checksum failures) via `codeDecode.decodeCode128Binary` **after** `barcodeValue()` ASCII filtering. Key thresholds: `SCANNABLE_BAR_MM = 0.25 mm` (2 dots at 203 dpi); `codeOnSmallLabels: false` suppresses codes on `h <= 19 mm`.

| Template | `FX3-01` bar (mm) | `CAM-FX3-01` bar (mm) | `LGT-APU-600D-PRO-01` bar (mm) | `CAM-FX3–01` (en-dash → `CAM-FX301`) | Fallback (`codeOnSmallLabels: true`) |
| --- | ---: | ---: | ---: | --- | --- |
| `t1` (32×10) | 0.2397 (thin) | 0.1758 (thin) | 0.1098 (thin) | Stripped to `CAM-FX301` | All → `qr` |
| `t1l` (45×15) | 0.2298 (thin) | 0.1685 (thin) | 0.1053 (thin) | Stripped to `CAM-FX301` | All → `qr` |
| `t2` (38×19) | 0.2893 (ok) | 0.2121 (thin) | 0.1326 (thin) | Stripped to `CAM-FX301` | `FX3-01` barcode; longer → `qr` |
| `tc` (98×15) | 0.2646 (ok) | 0.2455 (thin) | 0.1534 (thin) | Stripped to `CAM-FX301` | `FX3-01` barcode; longer → `qr` |
| `t2l` (45×25) | 0.3175 (ok) | 0.2424 (thin) | 0.1515 (thin) | Stripped to `CAM-FX301` | `FX3-01` barcode; longer → `qr` |
| `t2x` (51×25) | 0.3175 (ok) | 0.2788 (ok) | 0.1742 (thin) | Stripped to `CAM-FX301` | Long → `qr` |
| `t2m` (62×29) | 0.3175 (ok) | 0.3175 (ok) | 0.2159 (thin) | Stripped to `CAM-FX301` | Long → `qr` |
| `t3` (70×30) | 0.3175 (ok) | 0.3175 (ok) | 0.2462 (thin) | Stripped to `CAM-FX301` | Long → `qr` |
| `t4` (100×45) | 0.2646 (ok) | 0.2646 (ok) | 0.2136 (thin) | Stripped to `CAM-FX301` | Long → `qr` |
| `tsq` (40×40) | 0.2645 (ok) | 0.1939 (thin) | 0.1212 (thin) | Stripped to `CAM-FX301` | `FX3-01` barcode; longer → `qr` |
| `tcr` / `tov` | N/A | N/A | N/A | N/A | Always `qr` (curved) |
| `tp` / `tq` | N/A | N/A | N/A | N/A | Always `none` (text-only) |

*(Note: `CAM-FX3–01` silent stripping is tracked as `QP-06`.)*

---

## PDF Page Geometry Measurement Table (Chromium 1255)

Measured with `page.pdf({ preferCSSPageSize: true, printBackground: true })` and `jobBundle.pdfPageBoxes()`, tolerance `PDF_MM_TOLERANCE = ±0.25 mm`. DOM artwork checked via `compareArtworkPages()` (`±0.01 mm`).

| Scenario | Page | Planned (mm) | PDF MediaBox (mm) | Delta W / H (mm) | Tolerance | Status | `verifyBundle()` |
| --- | ---: | --- | --- | --- | --- | --- | --- |
| `a4-portrait` (20 mixed labels) | 1/1 | 210 × 297 | 209.889 × 297.011 | -0.111 / +0.011 | ±0.25 mm | PASS | — |
| `a4-landscape` (20 mixed labels) | 1/1 | 297 × 210 | 297.011 × 209.889 | +0.011 / -0.111 | ±0.25 mm | PASS | PASS (`30405` B) |
| `a3-portrait` (20 mixed labels) | 1/1 | 297 × 420 | 297.011 × 420.201 | +0.011 / +0.201 | ±0.25 mm | PASS | PASS (`30410` B) |
| `letter-portrait` (20 mixed labels) | 1/1 | 215.9 × 279.4 | 215.900 × 279.400 | 0.000 / 0.000 | ±0.25 mm | PASS | PASS (`30396` B) |
| `a4-portrait-cutter` (20 mixed, calibrated) | 1/1 | 210 × 297 | 209.889 × 297.011 | -0.111 / +0.011 | ±0.25 mm | PASS | PASS (`53775` B) |
| `mixed-roll` (`t1`) | 1/5 | 32 × 10 | 32.089 × 9.906 | +0.089 / -0.094 | ±0.25 mm | PASS | PASS (`25972` B) |
| `mixed-roll` (`t2x`) | 2/5 | 51 × 25 | 51.139 × 25.061 | +0.139 / +0.061 | ±0.25 mm | PASS | (same zip) |
| `mixed-roll` (`t3`) | 3/5 | 70 × 30 | 69.850 × 29.972 | -0.150 / -0.028 | ±0.25 mm | PASS | (same zip) |
| `mixed-roll` (`t4`) | 4/5 | 100 × 45 | 99.822 × 45.127 | -0.178 / +0.127 | ±0.25 mm | PASS | (same zip) |
| `mixed-roll` (`tc`) | 5/5 | 98 × 15 | 98.044 × 15.155 | +0.044 / +0.155 | ±0.25 mm | PASS | (same zip) |
| `roll-lanes-2` (51×25, 2-across, 2 mm gap) | 1/2 | 104 × 25 | 104.055 × 25.061 | +0.055 / +0.061 | ±0.25 mm | PASS | PASS (`17961` B) |
| `roll-lanes-2` | 2/2 | 104 × 25 | 104.055 × 25.061 | +0.055 / +0.061 | ±0.25 mm | PASS | (same zip) |

*All 7 scenarios passed `pageCheckOk: true` and `labelCheckOk: true`.*

---

## Export & Queue Parity Matrix

| Area / Check | Status | Details / Evidence |
| --- | --- | --- |
| QR SVG generation & independent decode (`codeDecode.decodeQrSvg`) | **PASS** | 1,152 / 1,152 decoded cleanly with exact payload & EC level (`audit-results.json`). |
| QR security validation (`parseQrPayload`, `validateQrBaseUrl`, `validateCustomQrUrl`) | **PASS** | Blocked `javascript:`, `data:`, `http:` downgrade, credentials in URL, lookalike `babinrentals.com.evil.com`, punycode `xn--`, and `/equipment/` path. |
| Dual-purpose / website URL field wiring (`qr_url` vs `product_url`/`public_url`) | **FAIL** | See `QP-01`. Editing URL in Designer never changes encoded QR; demo items use `/items/` and fall back to bare SKU. |
| `planJob` blocking invalid/empty `custom-url` when `showQr: true` | **FAIL** | See `QP-03`. Warning only (`plan.ok === true`); blank QR rendered. (`showQr: false` cleanly skips validation.) |
| `validateQrPrintability` vs `StickerRender` parity (`sizePreset`, `t1`, `settings.paperSize`, `rollDpi`, `hasContents`) | **FAIL** | See `QP-04` and `QP-07` (31 measured mismatches; `tsq` barcode/QR fallback flip). |
| Code 128 barcode decode & thin-bar fallback (ASCII SKUs) | **PASS** | 0 decode failures across 98 symbols; thin bars fall back to `qr` at `0.25 mm` (`audit-summary.txt`). |
| Code 128 non-ASCII SKU handling | **FAIL** | See `QP-06`. En-dash silently stripped (`CAM-FX3–01` → `CAM-FX301`); all-non-ASCII yields `barGeom: null`, `plan.ok: true`. |
| Mixed-size sheet packing (A4/A3/Letter, portrait & landscape, 20 labels; 2-page `t4` ×20) | **PASS** | 0 overlaps, 0 off-page, 20/20 placed; `t4` ×20 packed into 2 pages `[10, 10]`. |
| Reused sheet (`refeed`, `refeed` overlapping cutter mark blocked, `trimmed` + cutter blocked) | **PASS** | 0 placements inside `usedAreas`; mark-overlap and trimmed+cutter blocked. |
| Landscape trimmed piece minimum size (`160×100 mm`) | **FAIL** | See `QP-12`. Rejected even though rotated size fits `89×127 mm` minimum. |
| Cutter keep-clear zones & round/oval/landscape cutter blocks | **PASS** | `a4LandscapeCutterBlocked`, `roundCutterBlocked`, and `a4RefeedCutterOverlap` all blocked; 0 keep-clear intrusions. |
| Custom template production gate (`queueAdd` + `planJob`) | **PASS** | Blocked in `queueAdd` and `planJob` unless `customGeometryProof: true`. |
| HP-GL `.plt` & `.svg` cut file round-trip (`parsePltPaths`, `pltCutPaths`, `svgCutPaths`) | **PASS** | Max SVG err `0.00047 mm` (tol `0.01 mm`); max PLT err `0.01246 mm` (tol `0.05 mm`). Non-allowed commands `LB`, `VS`, and fractional `PU1.5,2;` rejected. |
| Chromium PDF MediaBox & `@page` sizing (A4/A3/Letter/mixed Roll/2-lane Roll) + `verifyBundle()` | **PASS** | All 7 PDFs within `±0.25 mm`; all 6 bundle ZIPs passed `verifyBundle()` (`pdf-geometry-results.json`). |
| PrintView roll/sheet/direct-print `qrConfig` propagation | **PASS** | `PrintView.jsx:1288,2053,2171`, `PlacedSticker.jsx:59`, and `BabinRentals-StickerApp.jsx:1057` all forward `qrConfig`. |
| No dielines/guides printed (Roll & Direct Print) | **FAIL** | See `QP-08`. Hidden `showCutMarks` persists onto Roll preview/print staging; Direct Print reads `settings.showCutMarks` and forces `outline`. |
| `exportJobBundle` preview-only lock cleanup | **FAIL** | See `QP-05`. `dispatchLock` and `exporting` leak on early return. |
| Selection mode row keys & `462d1d6` numbering lock | **FAIL** | See `QP-09` and `QP-10`. |
| Job history state machine & reprint preservation | **PASS** | All valid transitions accepted, premature `printed` / double `printed` / no-reason reprint / cut-without-cutter rejected, reprint preserved exact key `CAM-H1-01#1` (`copyOffset: 0`, `numberedOverride: true`). |
| Printer & cutter calibration save error handling | **PASS** | `savePrinterProfiles` and `saveCutterProfile` both threw on `{ ok: false, error: "QuotaExceededError" }`, caught in panels. |
| Media profile save/load error handling & `StockProfileEditor` `dpi` error binding | **FAIL** | See `QP-02` and `QP-13`. |
| Physical inkjet / A3 / Letter / thermal roll print output | **NOT RUN** | Hardware print tests are out of scope for headless audit; must be executed on Babin's actual printers. |
| Physical vinyl cutter registration & blade cut accuracy | **NOT RUN** | Hardware cutter tests require physical scrap vinyl and optical/manual origin alignment. |
| Physical phone camera & USB handheld scanner decoding (incl. `h < 25 mm` 2-module quiet zones) | **NOT RUN** | Only clean SVG software decoding was verified; physical ink spread, thermal dot rounding, glare, and 2-module quiet zones require physical scan tests. |

---

## Findings (`QP-01` – `QP-13`)

### QP-01 — Saved product URL field mismatch breaks Designer URL editing and demo items fall back to bare SKU
- **Priority:** `P1`
- **Scope:** `main f621d49` (also unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/utils/qrIdentity.js:328-350,374-376`, `src/config/tokens.ts:523-546`, `src/components/designer/QrSettingsPanel.jsx:88,194,199,214`, `BabinRentals-StickerApp.jsx:206,214,222,1111-1118`
- **Reproduction steps:**
  1. Open a demo item (`qr_url: "https://babinrentals.com/items/CAM-FX3-01"`) in Designer with `mode: "dual-purpose"`.
  2. Call `resolveQrPayload({ item, templateId: "t3", qrConfig: { mode: "dual-purpose" } })`.
  3. Set a product URL via `onUpdateProductUrl` (`{ product_url: "https://babinrentals.com/products/sony-fx3", public_url: "https://babinrentals.com/products/sony-fx3" }`) without setting `qr_url`.
  4. Resolve again.
- **Expected vs Actual:**
  - *Expected:* Editing the saved product URL updates the encoded QR payload, demo items resolve to valid URLs (or documented token URLs `/e/<token>`), and the UI placeholder matches the accepted route.
  - *Actual:* `savedProductQrPayload` and `labelShopLink` only read `item.qr_url` and enforce `/^\/products\/[^/]+\/?$/`. Both the demo item (`/items/CAM-FX3-01`) and an item with `product_url`/`public_url` set to `/products/sony-fx3` resolve silently to bare `"CAM-FX3-01"`. `QrSettingsPanel.jsx:214` placeholder suggests `/equipment/...`, which `parseQrPayload` rejects as `unsupported_route` (`Unrecognized QR path "/equipment/sony-fx3".`). Also `resolveQrPayload` never calls `buildDualPurposeQrUrl` despite JSDoc lines 3-4 claiming `/e/<token>` is the default payload.
- **Evidence:** `audit-results.json` (`urlFieldAudit`), `audit-summary.txt`
- **Linked issue/PR:** None observed in diff; affects `f621d49` and `d60d2e2`.
- **Regression-test idea:** Add a Vitest test exercising `onUpdateProductUrl` → `resolveQrPayload` in `dual-purpose` and `website-only` modes, asserting the saved URL is encoded and demo items don't silently drop their links.

### QP-02 — `saveMediaProfiles` silently ignores `{ ok: false }` from `storeSave`, and `useMediaProfiles` skips `storeLoadChecked`
- **Priority:** `P1`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/utils/mediaProfiles.js:431-439`, `src/components/print/useMediaProfiles.js:23-42`, `src/components/print/PrintView.jsx:575-596`, `src/utils/storage.js:29,96-97`
- **Reproduction steps:**
  1. Call `saveMediaProfiles(store, async () => ({ ok: false, electronOk: null, localOk: false, error: "QuotaExceededError" }))`.
  2. Compare with `savePrinterProfiles` and `saveCutterProfile` with the same failing `save` function.
- **Expected vs Actual:**
  - *Expected:* `saveMediaProfiles` throws when `storeSave` returns `{ ok: false }`, matching `calibration.ts:422,441`, so `PrintView.jsx:592` shows `stockError` instead of a false success toast. `useMediaProfiles` should use `storeLoadChecked` so a read failure cannot overwrite saved stock profiles with defaults.
  - *Actual:* `saveMediaProfilesIgnoresFailure: true` (`mediaSaveError: null`), while `savePrinterProfilesThrowsOnFailure: true` (`"QuotaExceededError"`) and `saveCutterProfileThrowsOnFailure: true` (`"QuotaExceededError"`). In `PrintView`, `.then(() => showToast("Saved stock: ..."))` executes even on failed storage writes, and `announceMediaChange()` reloads the old stock from storage, silently reverting the user's change.
- **Evidence:** `audit-results.json` (`saveErrorAudit`).
- **Linked issue/PR:** None.
- **Regression-test idea:** Unit-test `saveMediaProfiles` rejecting when `save` resolves `{ ok: false, error }`, and test `useMediaProfiles` refusing to overwrite storage after a failed `storeLoadChecked`.

### QP-03 — `planJob` allows printing empty or invalid `custom-url` QR codes (renders blank QR)
- **Priority:** `P1`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/utils/jobPlanner.js:673-675`, `src/utils/qrIdentity.js:369-372`, `src/components/sticker/QrCodeSvg.jsx:18-39`
- **Reproduction steps:**
  1. Plan an A4 job for `t3` with `codeType: "qr"`, `qrConfig: { version: 2, mode: "custom-url", customUrl: "javascript:alert(1)", showQr: true }` (or `customUrl: ""`).
  2. Inspect `plan.ok`, `plan.errors`, `plan.warnings`, and what `QrCodeSvg` renders for `value=""`.
- **Expected vs Actual:**
  - *Expected:* When `code === "qr"` and `qrConfig.showQr !== false`, an empty/invalid `custom-url` payload should block printing (`plan.ok === false` with an actionable error) rather than printing stickers with a missing QR code.
  - *Actual:* Both `invalidCustomUrlPlan` and `emptyCustomUrlPlan` return `{ ok: true, errors: [], warnings: ["CAM-FX3-01: configured QR has no valid payload. Review the code before printing.", "1 QR code is below the 0.25 mm per dot... (0.00 mm per dot)..."] }`, and `QrCodeSvg` returns `null` (blank space). `showQr: false` correctly returns `{ ok: true, errors: [], warnings: [] }`.
- **Evidence:** `audit-results.json` (`invalidCustomUrlPlan`, `emptyCustomUrlPlan`, `showQrFalsePlan`).
- **Linked issue/PR:** None.
- **Regression-test idea:** Add `planJob` tests asserting `plan.ok === false` for `mode: "custom-url"` with empty/`http:`/`javascript:` URL when `showQr: true`, and `plan.ok === true` when `showQr: false`.

### QP-04 — `validateQrPrintability` and `StickerRender` diverge on `sizePreset`, `t1` margins, `settings.paperSize`/`rollDpi`, and `hasContents`
- **Priority:** `P1`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/utils/qrIdentity.js:447-459`, `src/components/sticker/StickerRender.jsx:101-103,602-614,728-730,860,900,915`, `src/components/designer/QrSettingsPanel.jsx:76-83`
- **Reproduction steps:**
  1. Compare `validateQrPrintability` vs `StickerRender` rendered geometry across `sizePreset` (`auto`/`compact`/`standard`/`large`) on all QR templates.
  2. Switch `PrintView` Paper Format to `Roll` while `settings.paperSize` remains `"A4"`, and render a side-logo template (`t2x`, `t2l`, `t2m`, `t3`) with a `/products/` URL.
  3. Open `t4` with `contents` in `QrSettingsPanel`.
- **Expected vs Actual:**
  - *Expected:* Validator, `QrSettingsPanel`, and `StickerRender` compute identical `outerMm`, `marginModules`, and `moduleMm` for the active target `paperSize` and `rollDpi`.
  - *Actual:* **31 parity mismatches** measured:
    - `t1` (`auto`/`standard`): validator `0.3280 mm` (`margin=2`) vs rendered `0.3905 mm` (`margin=0`, delta `0.0625 mm`). `t1` `compact`: `0.2821 mm` vs `0.3905 mm` (delta `0.1084 mm`).
    - `t3` `large`: validator `0.9126 mm` (unclamped `baseDrawMm * 1.12`) vs rendered `0.8148 mm` (clamped to `inner`, delta `0.0978 mm`).
    - `t2x` `compact`: validator `0.5848 mm` (`margin=2`) vs rendered `0.5259 mm` (`margin=3`, delta `0.0589 mm`).
    - Side-logo `t2x` with product URL when `PrintView` selects `Roll` (203 dpi) while `settings.paperSize === "A4"`: `planJob` plans `0.3782 mm` (`outer=17.75 mm`, passes 203 dpi!), but `StickerRender.jsx:612` reads `settings?.paperSize || "A4"` and omits `rollDpi`, rendering **`0.2635 mm`** (`outer=12.75 mm`, **below the 0.375 mm 203-dpi roll floor**!). Same pattern on `t2l` (`0.3615 mm` vs `0.2500 mm`), `t2m` (`0.3782 mm` vs `0.3205 mm`), and `t3` (`0.3782 mm` vs `0.3718 mm`).
    - `QrSettingsPanel` omits `hasContents` and `rollDpi`: on `t4` with contents, reports `0.7907 mm` (`pad=4`) vs rendered `0.8372 mm` (`pad=3`).
- **Evidence:** `audit-results.json` (`parityChecks`, `hasContentsParity`), `audit-summary.txt` lines 1-32 and 242-246.
- **Linked issue/PR:** None.
- **Regression-test idea:** Extract a single shared QR geometry resolver used by `StickerRender`, `QrSettingsPanel`, and `jobPlanner`, passing explicit `paperSize`, `rollDpi`, and `hasContents`, and assert exact equality across all templates and presets.

### QP-05 — `exportJobBundle` permanently deadlocks `dispatchLock` and `exporting` when `plan.previewOnly` is true
- **Priority:** `P2`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/components/print/PrintView.jsx:891-897`
- **Reproduction steps:** Inspect lines 891-897 of `PrintView.jsx`: `dispatchLock.current = true; setExporting(true);` runs *before* `if (plan?.previewOnly) { setBundleError(...); return; }`, outside the `try { ... } finally { ... }` block.
- **Expected vs Actual:**
  - *Expected:* Early guard runs before locking `dispatchLock` and setting `exporting` (or inside `try/finally`).
  - *Actual:* If invoked with `plan.previewOnly === true`, both `Print` and `Export` remain permanently locked (`dispatchLock.current === true`, `exporting === true`) until remount.
- **Evidence:** Direct source inspection of `audit-main-wt/src/components/print/PrintView.jsx:891-897`.
- **Linked issue/PR:** None.
- **Regression-test idea:** Move the `plan?.previewOnly` guard above `dispatchLock.current = true` (or inside `try/finally`) and verify a follow-up print/export is not stuck.

### QP-06 — Non-ASCII characters silently stripped from Code 128 barcodes (all-non-ASCII SKU yields `barGeom: null`, `plan.ok: true`)
- **Priority:** `P2`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/utils/codeGeometry.js:154-158,224-227`, `src/utils/jobPlanner.js:640-644`
- **Reproduction steps:**
  1. Plan a job on `t3` with `codeType: "barcode"` and `sku: "CAM-FX3–01"` (U+2013 en-dash).
  2. Plan a job on `t3` with `codeType: "barcode"` and `sku: "—–"` (all non-ASCII).
- **Expected vs Actual:**
  - *Expected:* `planJob` blocks or warns when a barcode SKU loses characters under ASCII-only Code 128 Set B, and falls back to QR or blocks when `barcodeValue(sku)` is empty.
  - *Actual:* `barcodeValue("CAM-FX3–01")` silently returns `"CAM-FX301"` (mismatching printed label text and QR payload) with `plan.ok: true, errors: [], warnings: []`. For `"—–"`, `labelCodeType` returns `"barcode"`, `labelBarcodeGeometry` returns `null`, and `planJob` returns `{ ok: true, errors: [], warnings: [] }`.
- **Evidence:** `audit-summary.txt` lines 224-229, `audit-results.json` (`barcodeRows`).
- **Linked issue/PR:** None.
- **Regression-test idea:** Add tests in `codeGeometry` / `jobPlanner` checking that non-ASCII SKUs with `codeType: "barcode"` either warn + fall back to QR or fail preflight cleanly.

### QP-07 — `jobPlanner.js` omits `t.h >= 45` guard on `hasContents`, causing `tsq` barcode/QR fallback mismatch
- **Priority:** `P2`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/utils/jobPlanner.js:625` vs `src/components/sticker/StickerRender.jsx:132,714,720`
- **Reproduction steps:**
  1. Take an item with non-empty `contents` (e.g. a Flight Case item) and `sku: "CAM-FX3"`.
  2. Plan it on `tsq` (`40×40 mm`) with `codeType: "barcode"`.
- **Expected vs Actual:**
  - *Expected:* Both `jobPlanner` and `StickerRender` compute `hasContents = t.h >= 45 && parseContents(item?.contents).length > 0`.
  - *Actual:* `jobPlanner` passes `hasContents: true` (`pad=3 mm`, slot `34 mm`, `barMm=0.2576 mm`, `resolvedCode="barcode"`), while `StickerRender` passes `hasContents: false` (`pad=4 mm`, slot `32 mm`, `barMm=0.2424 mm`, `resolvedCode="qr"` — **switches to QR**!). `jobPlanner` validates a barcode that never prints and skips QR checks.
- **Evidence:** `audit-results.json` (`hasContentsParity.tsqFlipTest`), `audit-summary.txt` (via `audit-results.json`).
- **Linked issue/PR:** None.
- **Regression-test idea:** Add a parity test verifying `labelCodeType` in `jobPlanner` matches `StickerRender` for `tsq` with non-empty `item.contents` and SKU `"CAM-FX3"`.

### QP-08 — Hidden `showCutMarks` state leaks onto Thermal Roll preview/print staging, and Direct Print ignores `cutterMode` / forces `outline`
- **Priority:** `P2`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/components/print/PrintView.jsx:745-746,1663-1728,2033-2034,2051,2142-2143,2169`, `BabinRentals-StickerApp.jsx:1034-1035,1055`
- **Reproduction steps:**
  1. On `PrintView`, select `A4`, toggle `Cut Guides ON` (`showCutMarks = true`).
  2. Switch `Paper Format` to `Roll` (the `Cut Guides` toggle is now unmounted).
  3. Inspect props passed to `PlacedSticker` / `StickerRender` for Roll row preview/print and single-label Roll preview/print.
- **Expected vs Actual:**
  - *Expected:* Cut guides never render/print on Thermal Roll labels (or a visible toggle controls them), and Direct Print handles `showCutMarks` / `outline` consistently with `PrintView`.
  - *Actual:* `showCutMarks` stays `true` and is passed unconditionally into Roll preview and print staging (`showCutMarks={showCutMarks}`), printing dashed cut guides on roll labels with no visible way to turn them off. On Direct Print, `BabinRentals-StickerApp.jsx:1034,1055` passes `settings?.showCutMarks || false` and always sets `outline` to `true` on sheets.
- **Evidence:** Direct source trace of `audit-main-wt/src/components/print/PrintView.jsx` and `BabinRentals-StickerApp.jsx`.
- **Linked issue/PR:** None.
- **Regression-test idea:** E2E test enabling Cut Guides on A4, switching to Roll, and asserting no dashed cut-guide border renders inside the Roll staging DOM.

### QP-09 — Selection mode React row key uses `queueKeys[idx]` (full-queue array) for `selection.entries` indices
- **Priority:** `P2`
- **Scope:** `main f621d49` and carried branch `fix/print-queue-qty-numbering` (`462d1d6`)
- **File:line:** `src/components/print/PrintView.jsx:1246-1248`
- **Reproduction steps:**
  1. Queue `[Row A, Row B]`. Select only `Row B` and click `Prepare selected rows (1)`.
  2. `selection.entries` has `[Row B]` at `idx = 0`, yet `const rowKey = queueKeys[idx]` reads `queueKeys[0]` (`Row A`'s key).
- **Expected vs Actual:**
  - *Expected:* `rowKey` is computed from `selection.entries` (e.g. `const activeRowKeys = selection ? queueRowKeys(selection.entries) : queueKeys`), so keys always belong to the rendered entry.
  - *Actual:* `selection.entries` rows inherit keys from unrelated rows in `queue`, risking React key collisions/stale state during reconciliation.
- **Evidence:** Direct source inspection of `audit-main-wt/src/components/print/PrintView.jsx:1246-1248`.
- **Linked issue/PR:** Present on both `f621d49` and `462d1d6`.
- **Regression-test idea:** Derive row keys from the displayed list (`selection ? queueRowKeys(selection.entries) : queueKeys`).

### QP-10 — Branch `462d1d6`: Numbering button stays hidden during selection despite commit message
- **Priority:** `P2`
- **Scope:** branch `fix/print-queue-qty-numbering` (`462d1d6`)
- **File:line:** `src/components/print/PrintView.jsx:1314-1324`, `src/utils/queueEditing.js:41-48`, `tests-e2e/printQueueLocks.spec.js:47`
- **Reproduction steps:** Inspect `git show 462d1d6`. The commit removes `!selection &&` on the `Numbering` button and adds `disabled={... || Boolean(selection)}` and `title={selection ? QUEUE_LOCKED_REASON : undefined}`. However, `selection.entries` are built by `reprintEntriesFor`, which sets `numberedOverride: label.numbered`, so `editableNumbering(entry)` (`entry?.numberedOverride == null`) always returns `false`.
- **Expected vs Actual:**
  - *Expected:* Commit intent ("Quantity controls now stay on screen, disabled...") matches behavior and test; either `Numbering` is intentionally omitted on repacked selection copies (and the commit/comment states so clearly) or it renders disabled with the lock title.
  - *Actual:* Quantity and Remove controls stay visible and disabled with `QUEUE_LOCKED_REASON`, which is an improvement, **but** `Numbering` is still not rendered at all (`expect(numbering).toHaveCount(0)` in the branch's own test), leaving the `disabled`/`title` code added on line 1318-1319 dead during selection.
- **Evidence:** `git show 462d1d6` output inspected read-only.
- **Linked issue/PR:** Branch `fix/print-queue-qty-numbering` (`462d1d6`).
- **Regression-test idea:** Clarify UX intent and either drop the dead `Boolean(selection)` branch on `Numbering` (updating the commit message) or render a disabled `Numbering` button explicitly when `selection` is active.

### QP-11 — Small and curved templates fall below 203-dpi roll (0.375 mm), 300-dpi roll (0.254 mm), sheet (0.25 mm), and ISO 4-module quiet zone
- **Priority:** `P2`
- **Scope:** `main f621d49` (policy/physical scanability risk; `planJob` warns rather than blocks)
- **File:line:** `src/utils/codeGeometry.js:6-10,25,54-56`, `src/config/tokens.ts:619-638`, `src/utils/jobPlanner.js:678-695`
- **Reproduction steps:** Run `audit-qr-print.mjs` across all templates, modes, EC levels, and themes.
- **Expected vs Actual:**
  - *Expected:* Standard equipment labels meet ≥0.25 mm sheet / ≥0.375 mm (203 dpi roll) / ≥0.254 mm (300 dpi roll) and ISO 4-module quiet zone; exceptions require explicit physical scanner sign-off.
  - *Actual:* `80 / 1,152` fail sheet `0.25 mm` (`t1` with token URL is `0.2485 mm` at EC=L/M and `0.2000 mm` at EC=H; `t1` with `/products/` URL or `custom-url` is `0.2000 mm` at EC=M); `343 / 1,152` fail 203-dpi roll `0.375 mm` (including `t1` even for `sku-only` at `0.3280 mm`, `t1l`/`tc` token at `0.3379 mm`, `t2l` product URL at `0.3615 mm`, `tcr` product URL at `0.3538 mm`, `tov` token at `0.3548 mm`, `tsq` product URL at `0.3744 mm`); `86 / 1,152` fail 300-dpi roll `0.254 mm`; `241 / 1,152` have `< 4` quiet-zone modules (`t1`, `t1l`, `t2`, `tc`, documented non-standard 2-module compromise).
- **Evidence:** `audit-results.json`, Table 1A–1C above, `audit-summary.txt` lines 34-164 & 248-257.
- **Linked issue/PR:** Documented compromise in `codeGeometry.js:6-10`; physical scan test **`NOT RUN`**.
- **Regression-test idea:** Enforce blocking or explicit operator acknowledgement for `t1` dense URLs below `0.25 mm`, and complete physical scanner verification on Babin's thermal/inkjet kits before production rollout.

### QP-12 — `checkReuse` rejects landscape trimmed pieces whose rotated dimensions meet the minimum feed size
- **Priority:** `P3`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/utils/jobPlanner.js:103-109,455`
- **Reproduction steps:** Call `checkReuse({ mode: "trimmed", pageW: 160, pageH: 100, confirmedSafe: true }, { pageW: 210, pageH: 297, cutterOn: false })` vs `pageW: 100, pageH: 160`.
- **Expected vs Actual:**
  - *Expected:* Either consistently accept rotated minimum bounds (`Math.min(pw, ph) >= 89 && Math.max(pw, ph) >= 127`) or clarify that width must always be ≥89 and height ≥127 regardless of orientation.
  - *Actual:* `100 × 160 mm` passes (`errors: []`), while `160 × 100 mm` fails with `"A trimmed piece must be at least 89 x 127 mm for the printer to feed it."`, even though line 107 allows rotated sheet bounds and line 455 derives `printsLandscape = reuseCheck.pageW > reuseCheck.pageH`.
- **Evidence:** `audit-summary.txt` lines 235-237.
- **Linked issue/PR:** None.
- **Regression-test idea:** Add a unit test for `checkReuse` with `160 × 100 mm` trimmed piece.

### QP-13 — `StockProfileEditor` omits field-level error binding for `dpi`
- **Priority:** `P3`
- **Scope:** `main f621d49` (unaffected in `PR #92 d60d2e2`)
- **File:line:** `src/components/print/StockProfileEditor.jsx:22-43,201-207`
- **Reproduction steps:** Open a thermal stock profile in `StockProfileEditor`, enter invalid DPI (e.g. `100` or `203.5`), and click `Save changes`.
- **Expected vs Actual:**
  - *Expected:* `Print resolution, dpi` input displays its inline validation error and is prefixed with its field label in the error summary, matching `marginMm`, `gapMm`, `rollWidthMm`, etc.
  - *Actual:* `PROBLEM_FIELDS` and `FIELD_LABELS` omit `dpi` / `resolution`, and the `dpi` `NumberField` omits `error={errorFor("dpi")}`.
- **Evidence:** Direct source inspection of `audit-main-wt/src/components/print/StockProfileEditor.jsx:22-43,201-207`.
- **Linked issue/PR:** None.
- **Regression-test idea:** Component test entering `dpi = "99"` and asserting `aria-invalid="true"` and inline error text on the DPI field.
