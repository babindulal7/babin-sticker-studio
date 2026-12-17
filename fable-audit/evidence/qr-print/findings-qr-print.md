# QR, Print Queue and export geometry audit (`QP-*`)

Audit only. Nothing in the app was changed.

Counts: P0 1, P1 2, P2 8, P3 6, IDEA 1. Printed-scan acceptance was NOT RUN; "decodes" below means software decoding of the rendered artwork.

Note: these QP-* IDs come from this audit run. They do not match the QP-* IDs already in `fable-audit/FABLE_FINDINGS.md`. They must be reconciled before the register is final.

The earlier run's report is kept as `findings-qr-print.prior-run.md` in this folder. It is not repeated here; see section 7.

## Scope and method

- **Baseline:** `main` at `f621d49`, the built app served at `http://127.0.0.1:4400/`. Source read in the read-only worktree `audit-main-wt`.
- **PR #92 build** (`http://127.0.0.1:4401/`): only the QR payload matrix and the A4/roll geometry run were repeated there. Both gave the same results as main. The defect reproductions below were not repeated on 4401.
- **How the artwork was captured:** the app was driven in Chromium 1255 with a seeded `babin_sticker_queue`. `window.open` was replaced by a recorder, so the HTML the app writes into the print window was captured exactly and nothing was printed. That HTML is "the print document" below.
- **How codes were decoded:** from pixels of the rendered print document (print media), with jsQR for QR and ZXing (`@zxing/library`) for barcodes. Neither shares code with the app. For the PDF, Chromium's `page.pdf({ preferCSSPageSize: true })` output was rendered by Chromium's own PDF viewer at 600% and decoded with jsQR and ZXing.
- **How sizes were measured:** bounding boxes in the print document at 96 px per inch, converted to mm. PDF page sizes from the `MediaBox`.
- **Data:** synthetic items only. No network beyond the two local servers (all other requests were blocked in the harness). No printer, no `%APPDATA%`, no git or GitHub action.
- **Printed-scan acceptance was NOT RUN.** Every "decodes" below means software decoding of the rendered artwork. It says nothing about ink spread, thermal dot rounding, glare or a real scanner.

Scripts are `lib.cjs` and `r2-*.cjs` in this folder; results are `r2-*.json` / `r2-*.log`.

Files from an earlier run are also in this folder (`audit-*.mjs`, `audit-results.json`, `sample-*.pdf/.zip`, `findings-qr-print.prior-run.md`). That run imported source modules instead of driving the built app, and used the app's own decoder. Its claims are not repeated here unless this run re-observed them; see section 7.

## Summary

| Priority | Count | IDs |
|---|---:|---|
| P0 | 1 | QPA-01 |
| P1 | 2 | QPA-02, QPA-03 |
| P2 | 8 | QPA-04 to QPA-11 |
| P3 | 6 | QPA-12 to QPA-17 |
| IDEA | 1 | QPA-18 |

## 1. QR payload: what is encoded

Observed by decoding, and matching `src/utils/qrIdentity.js:356-380` and `src/config/tokens.ts:523-558`:

- Label under 25 mm tall (`t1`, `t1l`, `t2`, `tc`): the bare SKU, trimmed.
- Label 25 mm and taller: the saved product link with the SKU added (`https://babinrentals.com/products/<slug>?sku=<SKU>`), but only when the item has a saved `qr_url` that is HTTPS, on `babinrentals.com`, and of the form `/products/<slug>`. An existing query is kept, a `#fragment` is dropped, the SKU is percent-encoded.
- Any other saved link (not a URL, another host, `http:`, `/items/...`) or no saved link: the bare SKU. No warning is shown (QPA-13).
- Numbered units: each label's own numbered SKU (`NUM-FX6-01`, `-02`, `-03`).
- **No label encoded a permanent token link** (`/e/<token>`). The header of `qrIdentity.js` (lines 3-4) describes that as the default payload, but `resolveQrPayload` never calls `buildDualPurposeQrUrl`.

### QR decode table (condensed)

Main `f621d49`, A4, white labels, `codeOnSmallLabels` on. 20 cases × 12 templates = 264 labels (the numbered case prints 3). **264 of 264 decoded to the expected payload, and the SKU recovered from the payload equals the label's SKU in all 264.** Full table, one row per label: `decode-table-full.md`. Raw: `r2-qr-cases-4400.json`. PR #92 build: also 264 of 264 (`r2-qr-cases-4401.json`).

Cases: plain `CAM-FX3-01`; leading zeros `000123`; mixed case `Cam-Fx3-01a`; ampersand `A&B-01`; spaces `CAM FX3 01`; slash `CAM/FX3/01`; hash `CAM#FX3-01`; percent `CAM%20FX3`; Unicode `CÁM-Ω-01`; 40 characters; SKU padded with spaces; saved product link (plain, `U&R/L #1%`, Unicode with query and fragment, 40 characters); invalid link; other host; `/items/` route; `http:`; numbered ×3.

| Template | Size mm | Case | Expected payload | Decoded | Modules | Module mm | Quiet zone (modules) | Verdict |
|---|---|---|---|---|---:|---:|---:|---|
| t1 | 32 x 10 | plain SKU | `CAM-FX3-01` | same | 21 | 0.390 | 1.62 | PASS decode; quiet zone under 4 |
| t1 | 32 x 10 | 40-char SKU | 40-char SKU | same | 29 | 0.283 | 2.24 | PASS decode; quiet zone under 4 |
| t1 | 32 x 10 | saved link | `URL-FX3-01` (bare SKU, label under 25 mm) | same | 21 | 0.390 | 1.62 | PASS decode |
| t1l | 45 x 15 | plain / 40-char | SKU | same | 21 / 29 | 0.429 / 0.340 | 2.86 / 2.34 | PASS decode; quiet zone under 4 |
| t2 | 38 x 19 | plain / 40-char | SKU | same | 21 / 29 | 0.548 / 0.397 | 2.19 / 3.02 | PASS decode; quiet zone under 4 |
| tc | 98 x 15 | plain / 40-char | SKU | same | 21 / 29 | 0.429 / 0.340 | 2.86 / 2.34 | PASS decode; quiet zone under 4 |
| t2x | 51 x 25 | plain SKU | `CAM-FX3-01` | same | 21 | 0.393 | 5.05 | PASS |
| t2x | 51 x 25 | saved link | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | same | 37 | 0.266 | 4.52 | PASS |
| t2x | 51 x 25 | saved link, 40-char SKU | link `?sku=URL-APUTURE-...-00001` | same | 41 | 0.252 | 4.76 | PASS (0.002 mm above the sheet minimum) |
| t2l | 45 x 25 | plain / saved link / link + 40-char | SKU / link / link | same | 21 / 37 / 41 | 0.362 / 0.252 / 0.252 | 4.31 / 4.76 / 4.76 | PASS |
| t2m | 62 x 29 | plain / saved link / link + 40-char | SKU / link / link | same | 21 / 37 / 41 | 0.503 / 0.322 / 0.292 | 4.38 / 4.72 / 5.10 | PASS |
| t3 | 70 x 30 | plain / saved link / link + 40-char | SKU / link / link | same | 21 / 37 / 41 | 0.583 / 0.374 / 0.339 | 4.06 / 4.21 / 4.54 | PASS |
| t3 | 70 x 30 | link + Unicode SKU, query, fragment | `...?ref=shelf&sku=%C3%9CRL-%CE%A9-02` (fragment dropped) | same; `sku` parameter reads `ÜRL-Ω-02` | 41 | 0.339 | 4.54 | PASS |
| t3 | 70 x 30 | link + `U&R/L #1%` | link with the SKU percent-encoded | same; `sku` parameter reads `U&R/L #1%` | 37 | 0.374 | 4.21 | PASS |
| t3 | 70 x 30 | invalid / other host / `/items/` / `http:` link | bare SKU | same | 21 | 0.583 | 4.06 | PASS (silent fallback, QPA-13) |
| t4 | 100 x 45 | plain / saved link / link + 40-char | SKU / link / link | same | 21 / 37 / 41 | 1.175 / 0.792 / 0.725 | 5.02 / 4.51 / 4.65 | PASS |
| tsq | 40 x 40 | plain / saved link / link + 40-char | SKU / link / link | same | 21 / 37 / 41 | 0.587 / 0.376 / 0.341 | 4.04 / 4.19 / 4.51 | PASS |
| tcr | 30 mm round | plain / saved link / link + 40-char | SKU / link / link | same | 21 / 37 / 41 | 0.555 / 0.356 / 0.323 | 4.16 / 4.37 / 4.72 | PASS |
| tov | 51 x 25 oval | plain / saved link / link + 40-char | SKU / link / link | same | 21 / 37 / 41 | 0.443 / 0.299 / 0.270 | 4.71 / 4.01 / 4.44 | PASS |
| tp, tq | 32 x 10, 51 x 25 | any | no code by design | none drawn | - | - | - | n/a |

### QR physical quality (measured, not a scan claim)

Sheet, three colours, SKU payload and product-link payload: `r2-qr-quality.json`. All 72 codes decoded with both jsQR and ZXing at 5 raster scales when cropped to the code (`r2-decode-robust.json`).

- **Smallest module on a sheet:** 0.2518 mm (`t2x` and `t2l`, product link with a 40-character SKU). The app's own sheet minimum is 0.25 mm. Nothing measured below it on a sheet.
- **On a roll** the app's minimum is 0.375 mm (203 dpi). With the roll chosen on the Print page, 8 of 24 codes were below it, down to 0.252 mm. The job stays "Ready" with a warning (QPA-04).
- **Quiet zone, requirement 4 modules:** met on every label 25 mm and taller (4.01 to 5.15). **Not met on any label under 25 mm:** `t1` 1.62 to 2.54, `t1l` and `tc` 2.34 to 2.86, `t2` 2.09 to 3.02. The app targets 2 modules there on purpose (`codeGeometry.js:6-10`, `25`). White `t1` is below even that target because the printed label outline sits inside the zone (QPA-11, QPA-12).
- **Squareness:** width equals height for all 264 + 72 codes (difference under 0.005 mm). Module count across equals module count down.
- **Contrast:** squares are `#000000` on a `#FFFFFF` panel on all three colours. Black and yellow labels put the code in a white panel; white labels (except `t1`) add a 0.3 mm black frame around the panel.
- **Colour changes the size:** black labels have no frame, so modules are slightly larger (`t3` link 0.387 vs 0.374); black and yellow `t1` add a panel, so modules drop from 0.390 to 0.314 mm.
- ZXing alone failed on 14 of 30 oval (`tov`) product-link codes in the PDF render while jsQR read all 30 (`r2-fill-post-urls.json`). Recorded as an observation about one decoder, not a finding.

## 2. Barcode

Observed in the print document (`r2-barcode.json`, `r2-decode-robust.json`, `r2-19-t1l-barcode.cjs`):

- **Symbology: Code 128** (ZXing reports `CODE_128`; source `BarcodeSvg.jsx:13`). All-digit SKUs use the compact digit set. No Code 39.
- **Quiet zone:** 10 modules at each end on every barcode (2.4 to 3.4 mm).
- **Human-readable text:** none inside the symbol; the SKU is printed as label text above it.
- **Bar width vs `SCANNABLE_BAR_MM` (0.25 mm):** white labels 0.254 to 0.318 mm. Black and yellow `tsq` printed `FX3-01` at **0.239 mm**, under the limit (QPA-08).
- **Too-thin barcode becomes a QR:** yes. `LGT-APU-600D-PRO-01` printed a QR on every size; `CAM-FX3-01` printed a QR on `t1`, `t1l`, `t2`, `t2l`, `tc`, `tsq`. Those QR codes decoded to the SKU.
- **ASCII SKUs decoded correctly** (`FX3-01`, `CAM-FX3-01`, `000123`, `A&B 01/#%`).
- **Non-ASCII SKUs do not** (QPA-01, QPA-03).
- Round and oval labels always print a QR, as designed.

| Template | `FX3-01` | `CAM-FX3-01` | `LGT-APU-600D-PRO-01` | `000123` |
|---|---|---|---|---|
| t1 32 x 10 | QR | QR | QR | **no code at all** (QPA-03) |
| t1l 45 x 15 | QR | QR | QR | barcode 0.265 mm |
| t2 38 x 19 | barcode 0.279 | QR | QR | barcode 0.318 |
| tc 98 x 15 | barcode 0.265 | QR | QR | barcode 0.265 |
| t2l 45 x 25 | barcode 0.318 | QR | QR | barcode 0.318 |
| t2x 51 x 25 | barcode 0.318 | barcode 0.272 | QR | barcode 0.318 |
| t2m 62 x 29 | barcode 0.318 | barcode 0.318 | QR | barcode 0.318 |
| t3 70 x 30 | barcode 0.318 | barcode 0.318 | QR | barcode 0.318 |
| t4 100 x 45 | barcode 0.265 | barcode 0.265 | QR | barcode 0.265 |
| tsq 40 x 40 | barcode 0.254 (white), **0.239 (black, yellow)** | QR | QR | barcode 0.318 |

## 3. Geometry

42 labels, all 14 built-in sizes × 3, mixed colours. `r2-geometry-4400-sheets.json`, `r2-geometry-4400-guides-roll.json`.

### Label size: nominal vs measured in the print document

Identical on A4 portrait, A4 landscape, A3, Letter and roll.

| Template | Nominal mm | Measured mm | Largest deviation mm |
|---|---|---:|
| t1 | 32 x 10 | 31.998 x 9.996 | 0.004 |
| t1l | 45 x 15 | 44.996 x 14.999 | 0.004 |
| t2 | 38 x 19 | 37.997 x 18.996 | 0.004 |
| t2x | 51 x 25 | 50.998 x 24.999 | 0.002 |
| t2l | 45 x 25 | 44.996 x 24.999 | 0.004 |
| tc | 98 x 15 | 97.999 x 14.999 | 0.001 |
| t2m | 62 x 29 | 61.999 x 28.997 | 0.003 |
| t3 | 70 x 30 | 69.999 x 29.997 | 0.003 |
| t4 | 100 x 45 | 99.996 x 44.996 | 0.004 |
| tp | 32 x 10 | 31.998 x 9.996 | 0.004 |
| tq | 51 x 25 | 50.998 x 24.999 | 0.002 |
| tsq | 40 x 40 | 39.998 x 39.998 | 0.002 |
| tcr | 30 x 30 | 29.997 x 29.997 | 0.003 |
| tov | 51 x 25 | 50.998 x 24.999 | 0.002 |

The deviations are sub-pixel layout rounding. With margin 0 and gap 0 the packer turned 10 labels by 90 degrees; their footprints were still within 0.005 mm.

### Page size and packing

| Setup | `@page` rule | PDF pages | PDF page mm (MediaBox) | Labels placed | Outside margin | Overlaps / gap under setting | Preview vs print (page 1) |
|---|---|---:|---|---:|---:|---:|---|
| A4 portrait, margin 5, gap 1.5 | `210mm 297mm; margin: 0mm` | 2 | 209.889 x 297.011 | 42 (29 + 13) | 0 | 0 | 29 of 29 matched, max 0.007 mm |
| A4 landscape | `297mm 210mm` | 2 | 297.011 x 209.889 | 42 | 0 | 0 | 29 of 29, 0.007 mm |
| A3 portrait | `297mm 420mm` | 1 | 297.011 x 420.201 | 42 | 0 | 0 | 42 of 42, 0.007 mm |
| US Letter | `215.9mm 279.4mm` | 2 | 215.900 x 279.400 | 42 (28 + 14) | 0 | 0 | 28 of 28, 0.009 mm |
| A4, cut guides on | `210mm 297mm` | 2 | 209.889 x 297.011 | 42 | 0 | 0 | 29 of 29 |
| A4, margin 0, gap 0 | `210mm 297mm` | 1 | 209.889 x 297.011 | 42 (10 turned) | 0 | 0 | 42 of 42, 0.008 mm |
| Roll, one label per page | one named `@page` per size, `margin: 0mm` | 42 | per label, see below | 42 | n/a | n/a | not compared |
| A4 with vinyl cutter marks | `210mm 297mm` | 1 | 209.889 x 297.011 | 12 | 0 | 0 | not compared |

Roll PDF page sizes are rounded by Chromium to its own units: `t1` 32.089 x 9.906 (nominal 32 x 10), `t1l` 45.127 x 15.155, `t2` 38.100 x 19.050, `t2x` 51.139 x 25.061, `tc` 98.044 x 15.155, `t2m` 62.061 x 28.956, `t3` 69.850 x 29.972, `t4` 99.822 x 45.127, `tsq` 39.878 x 39.878, `tcr` 29.972 x 29.972. The largest difference is 0.178 mm. One label per page held (42 pages for 42 labels).

Not scaled to fit: the print document has no `transform: scale` and no `zoom`; `.page-sheet` is exactly the page size with `padding: 0`; `@page` margin is 0.

Vinyl cutter mode: label outlines are removed, each label gets a 1 mm bleed box in its own colour, and one SVG overlay carries the marks and the 100 mm ruler. SVG cut file: 12 cut paths against 12 printed labels, largest difference 0.008 mm. PLT file: 12 pen-down paths whose sizes equal the label sizes.

## 4. Checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | QR payload equals expected, 20 cases × 12 templates (main) | PASS 264/264 | `r2-qr-cases-4400.json`, `decode-table-full.md` |
| 2 | Same on PR #92 build | PASS 264/264 | `r2-qr-cases-4401.json` |
| 3 | SKU recovered from payload equals label SKU | PASS 264/264 | `r2-qr-cases-4400.json` (`identityMatch`) |
| 4 | QR decodes on white, black, yellow (cropped code, 2 decoders, 5 scales) | PASS 72/72 | `r2-qr-quality.json`, `r2-decode-robust.json` |
| 5 | QR decodes from the Chromium PDF, mixed sheets | PASS 72/72 on the three colour sheets | `r2-pdf-decode.log`, `r2-quality-*.pdf` |
| 6 | QR decodes from the PDF, full sheet of Micro Tags | FAIL: black 144/150, yellow 144/150; white 150/150 | `r2-fill-post-t1dark-warning-t2.json`, `pdfview-fill-t1-dark-rows-y246-258.png` (QPA-02) |
| 7 | QR decodes from the PDF, full sheets of `t2`, `t2x` link, `t2l` link, `tov` link, `t3` | PASS 65/65, 30/30, 40/40, 30/30, 16/16 (jsQR) | `r2-fill-post-urls.json` |
| 8 | Smallest module at or above 0.25 mm on a sheet | PASS, 0.2518 mm | `r2-qr-cases-4400.json` |
| 9 | Smallest module at or above 0.375 mm on a roll | FAIL, 8 of 24 below, warning only | `r2-roll-cutter.json` (QPA-04) |
| 10 | Quiet zone at least 4 modules | PASS at 25 mm and taller; FAIL under 25 mm (1.62 to 3.02) | `r2-qr-quality.json` (QPA-12) |
| 11 | QR is square | PASS | `r2-qr-cases-4400.json`, `r2-qr-quality.json` |
| 12 | Barcode symbology, quiet zone, ASCII decode | PASS, Code 128, 10 modules | `r2-barcode.json`, `r2-decode-robust.json` |
| 13 | Barcode decodes to its own SKU for non-ASCII SKUs | FAIL | `r2-decode-robust.json` (QPA-01) |
| 14 | A requested code is always printed | FAIL | `shot-bcl-t3-_.png`, `shot-bcl-t1-000123.png` (QPA-03) |
| 15 | Bar width at or above 0.25 mm | FAIL on black and yellow `tsq` (0.239 mm) | `r2-barcode.json` (QPA-08) |
| 16 | Too-thin barcode falls back to QR | PASS | `r2-barcode.json` |
| 17 | Label box equals nominal size | PASS, max 0.0043 mm | `r2-geometry-4400-sheets.json` |
| 18 | No overlap, nothing outside margins, gap respected | PASS, 6 sheet setups | same |
| 19 | Page not scaled; `@page` size correct; PDF page size | PASS, PDF within 0.21 mm | same, `r2-geo-*.pdf` |
| 20 | Portrait and landscape | PASS | same |
| 21 | Roll: one page per label at label size | PASS, PDF within 0.18 mm | `r2-geometry-4400-guides-roll.json` |
| 22 | Dielines absent from the print document | PASS, 0 found | `r2-geo-*.html` |
| 23 | Cut guides absent unless chosen | PASS on sheets; FAIL on roll after they were on for a sheet | `r2-geo-a4-cutguides-then-roll.html` (QPA-07) |
| 24 | Label edge outline absent from the print document | FAIL, printed on all 42 labels | `r2-geo-a4-portrait.html` (QPA-11) |
| 25 | Fonts embedded as `data:` | PASS, 7 `@font-face`, all `data:`, no remote URL; PDF embeds Atkinson Bold and ExtraBold | `r2-geometry-4400-sheets.json` |
| 26 | Logo present | PASS, 42/42 `data:` images loaded | same |
| 27 | Category badge present | Present on `t4` only; other sizes print none | label text in `r2-qr-cases-4400.json` (QPA-16) |
| 28 | No external request from the print document | PASS, 0 | same |
| 29 | Print-page preview equals print document | PASS, positions and sizes within 0.01 mm | `r2-geometry-4400-sheets.json` |
| 30 | SVG and PLT cut files equal printed label boxes | PASS, 0.008 mm | `r2-roll-cutter.json`, `r2-cut-*.svg`, `r2-cut-*.plt` |
| 31 | Quantity by buttons and typed | PASS; 0, -3, 2.5, 501 and empty are refused with a message | `r2-queue-ui-4400.json` |
| 32 | Remove a line | PASS, undo offered for 6 seconds | same |
| 33 | Clear queue asks first | PASS; no undo afterwards (QPA-18) | `r2-ui-C3-clear-dialog.png` |
| 34 | Numbering editor | Works; discoverability problem (QPA-14) | `r2-ui-A5-numbering-closed.png` |
| 35 | Per-line style edit | PASS | `r2-ui-A6-style.png` |
| 36 | Selection jobs: rows, page, labels | PASS, prints only the selection, queue kept | `r2-queue-ui-4400.json` |
| 37 | Quantity controls during a selection job (f621d49) | Vanish, no reason given (QPA-09) | `r2-ui-B1-selection.png` |
| 38 | Back to full queue | PASS | `r2-queue-ui-4400.json` |
| 39 | Thumbnails, page navigation | PASS, 30 of 30 thumbnails; next page shows different labels | same |
| 40 | Duplicate-print warning is warning only | PASS | `r2-history-errors-4400.json` (D3 to D5) |
| 41 | Sent / printed / not printed kept apart | PASS | same (D1 to D3) |
| 42 | Reprint from history | PASS, needs ticked labels and a reason | same (D6), `r2-ui-D6-reprint-form.png` |
| 43 | Pop-up blocked | PASS, message shown, `print_failed` recorded, Print stays usable | same (E1) |
| 44 | Empty queue | PASS | same (E2) |
| 45 | Label with no SKU | PASS, blocked with a clear reason | same (E3) |
| 46 | Item deleted from the Library | Prints from the queue's own copy, no notice (QPA-10) | same (E4) |
| 47 | Unknown `templateId` in storage | Prints as 70 x 30 mm silently (QPA-06) | same (E5) |
| 48 | `qty` 0, `"abc"`, -5, 2.7 in storage | Prints 1, 1, 1, 2 silently (QPA-06) | same (E6, E7) |
| 49 | `null` entry in the stored queue | Blank app (QPA-05) | `r2-ui-E10-null-entry.png` |
| 50 | Print dialog cancelled | Browser: cannot be known, labels stay "unknown until confirmed". Desktop app: NOT RUN | source `printUtils.ts:425-429`, `PrintView.jsx:848-866` |
| 51 | Electron `print:html`, "Save print-ready PDF", job bundle zip | NOT RUN (desktop app not started) | - |
| 52 | Partly used sheet start position | NOT RUN in this run | - |
| 53 | Designer preview vs print document | NOT RUN (only the Print page preview was compared) | - |
| 54 | Physical print, ruler, phone or handheld scan, thermal printer, cutter | NOT RUN | - |

Job history, as recorded in `babin_job_history` during the run: Print click writes `revision_ready` then `print_submitted`; "Confirm printed" writes `printed`; "Did not print" writes `print_failed`; a blocked pop-up writes `print_submitted` then `print_failed`; a reprint writes `reprint_requested`, `revision_ready`, `print_submitted` under job id `<job>-R1`. While labels are "unknown until confirmed" the Print button is disabled for any job that contains them.

## 5. Findings

### QPA-01 — A barcode drops every non-ASCII character and can scan as another item's SKU
- **Priority:** P0. **Type:** wrong identity in a printed code. **Commit:** `f621d49`.
- **Reproduce:** Queue two items on `t3` with code type barcode: SKU `LNS-É01` and SKU `LNS-01`. Print. Decode both barcodes from the print document.
- **Expected:** each barcode reads its own SKU, or the job is blocked, or the label falls back to a QR.
- **Actual:** the label that prints the text `LNS-É01` carries a Code 128 barcode that reads `LNS-01`, the other item's SKU. `CÁM-Ω-01` reads `CM--01`. Observed on `t2`, `t2l`, `t2x`, `t2m`, `t3`, `t4`, `tc`, `tsq`, 5 of 5 raster scales each. Job status showed "Ready" with no warning.
- **Impact:** a scan of that sticker books or returns a different asset. Only reachable with barcode code type and a SKU holding accents, Greek, an en dash or similar. The default code type is QR, where the same SKUs decoded correctly, so exposure in practice is narrow; a pasted en dash from a spreadsheet is the realistic route.
- **Root cause:** `src/utils/codeGeometry.js:154-158` (`barcodeValue` strips everything outside `\x20-\x7E`), used by `BarcodeSvg.jsx:40`. `jobPlanner.js:610-611` checks only that the SKU is not empty; `640-644` checks bar width only.
- **Proposed fix:** if `barcodeValue(sku) !== sku.trim()`, print a QR instead (as for a too-thin barcode) and say so in the job status; or block the job.
- **Regression test:** plan and render `t3` barcode for `LNS-É01`; assert the code drawn is a QR that decodes to `LNS-É01`, or that `plan.ok` is false.
- **Effort:** S. **Confidence:** high. **Evidence:** `r2-barcode.json`, `r2-decode-robust.json`, `r2-barcode-light.html`.

### QPA-02 — Black and yellow Micro Tag QR codes lose their last row at some sheet positions
- **Priority:** P1. **Type:** undecodable code in the final artwork. **Commit:** `f621d49`.
- **Reproduce:** "codes on small labels" on. Queue one item `CAM-FX3-01` on `t1` (32 x 10 mm), colour black, quantity 150, marked as copies. A4, margin 5, gap 1.5. Print, save the PDF, decode every code.
- **Expected:** 150 of 150 decode.
- **Actual:** 144 of 150. All 6 labels in the sheet row at y = 258 mm fail with both jsQR and ZXing. Same for yellow. In the render the bottom module row of those codes is missing: the lower-left finder square has no bottom bar. White `t1` decoded 150 of 150. The same loss appeared at a different position (y about 181 mm) in a mixed black and yellow sheet, in both the HTML render and the PDF.
- **Measurements:** module 0.314 mm, 21 modules, 0 margin modules inside the SVG, SVG 6.602 mm in an 8.198 mm white panel. In the failing row the SVG's top edge falls at a 0.53 px fraction.
- **Impact:** about 4% of a full sheet of black or yellow Micro Tags carry a code that does not read, with no warning. Which labels fail depends on where the packer puts them.
- **Root cause:** hypothesis. `QrCodeSvg.jsx:43-56` draws the squares edge to edge in the SVG viewport (`margin` 0 for this label) and sizes the SVG with `width/height: 100%` inside a padded flex box. The SVG viewport clip is snapped to whole pixels; one CSS pixel is 0.26 mm, most of a 0.314 mm module. Codes drawn with 1 or more margin modules did not show the loss.
- **Proposed fix:** never draw the squares flush to the SVG edge: add `overflow: visible` on the `<svg>`, or keep at least 1 blank module in the viewBox and take it out of the panel padding.
- **Regression test:** end-to-end: fill an A4 sheet with black `t1` labels, make the PDF, decode every code from a render of the PDF; assert all decode.
- **Effort:** S for the change, M for the test. **Confidence:** high that the artwork is wrong at those positions; medium on the cause. Whether a given printer reproduces it on paper was NOT RUN.
- **Evidence:** `r2-fill-post-t1dark-warning-t2.json`, `r2-fill-t1-dark.pdf`, `pdfview-fill-t1-dark-rows-y246-258.png`, `pdfview-t1-warning-CAM.png`, `shot-t1dbg-r2-barcode-warning-CAM-FX3-01.png`.

### QPA-03 — A label can print with no code at all while the job says "Ready"
- **Priority:** P1. **Type:** missing code, no warning. **Commit:** `f621d49`.
- **Reproduce (three ways):**
  1. Barcode code type, SKU with no ASCII characters (`ΩΩΩ`), any rectangular size. The label prints name and SKU text and an empty 300 x 150 px SVG where the barcode should be.
  2. Barcode code type, "codes on small labels" on, `t1` Micro Tag, SKU `000123` (short enough that the barcode is not "too thin"). The Micro Tag layout draws only QR codes, so nothing is drawn.
  3. A stored queue entry with an unknown code type (`options.codeType: "datamatrix"`).
- **Expected:** a code, or a blocked job with a reason.
- **Actual:** no code; job status "Ready"; no warning.
- **Impact:** stickers that cannot be scanned leave the printer unnoticed.
- **Root cause:** (1) `BarcodeSvg.jsx:38-43` does nothing on an empty value; `codeGeometry.js:224-227` treats "no geometry" as "not too thin". (2) `StickerRender.jsx:491-515` handles `code === "qr"` only, while `jobPlanner.js:640-645` accepts the barcode. (3) `tokens.ts:663` passes any string through.
- **Proposed fix:** in `labelCodeType`, return `"qr"` when the barcode value is empty or the template cannot draw a barcode; whitelist code types; add a planner error when a label that should carry a code has none.
- **Regression test:** render each template with barcode type and SKUs `ΩΩΩ`, `000123`; assert a decodable code exists in the markup or `plan.ok` is false.
- **Effort:** S. **Confidence:** high. **Evidence:** `shot-bcl-t3-_.png`, `shot-bcl-t1-000123.png`, `r2-barcode.json`, `r2-history-errors-4400.json` (E12).

### QPA-04 — On a roll, the QR size follows the paper saved in Settings, not the paper chosen on the Print page
- **Priority:** P2. **Type:** print quality, misleading preflight. **Commit:** `f621d49`.
- **Reproduce:** Settings paper A4. Queue `t2x`, `t2l`, `t2m`, `t3` items that have a saved product link. On the Print page choose "Thermal Roll". Print. Then repeat with Settings paper set to Roll.
- **Expected:** the same artwork both times, sized for the roll's 0.375 mm minimum, and a warning that states the size really printed.
- **Actual:** chosen on the Print page: modules 0.266 (`t2x`), 0.252 (`t2l`), 0.322 (`t2m`), 0.374 (`t3`). Saved in Settings: 0.380, 0.363, 0.380, 0.380. The warning text is identical in both cases ("URL-FX3-01 on 51 x 25 mm (0.26 mm per dot)"), so in the second case it reports a size that is not printed. The job is "Ready" in both.
- **Impact:** roll labels printed after switching paper on the Print page carry codes about 30% finer than the app's own roll minimum. The operator is warned, but not blocked, and the figure can be wrong.
- **Root cause:** `StickerRender.jsx:609-613` passes `settings?.paperSize` to `sideLogoQrGeometry`; `PrintView.jsx:241` keeps its own `paperSize` state. `jobPlanner.js:656-659` calls `labelQrGeometry` without the paper, so it always measures the A4 variant.
- **Proposed fix:** pass the job's paper and dpi into `StickerRender` from `PrintView`/`PlacedSticker`, and into `labelQrGeometry` in the planner.
- **Regression test:** render `t2x` with a link for a roll job while `settings.paperSize` is A4; assert module at or above 0.375 mm and that the planner's figure equals the rendered one.
- **Effort:** M. **Confidence:** high. **Evidence:** `r2-roll-cutter.json`, `r2-roll-via-print-page.html`, `r2-roll-via-settings.html`.

### QPA-05 — One `null` entry in the saved queue leaves the whole app blank
- **Priority:** P2. **Type:** reliability, no recovery path. **Commit:** `f621d49`.
- **Reproduce:** set `babin_sticker_queue` to `[null, {valid entry}]` and load the app.
- **Expected:** the bad entry is dropped and reported, or the error boundary offers a reset.
- **Actual:** white page, no controls, console `TypeError: Cannot read properties of null (reading 'qty')`. Still blank after reload. The stored queue is unchanged.
- **Impact:** a damaged save or a bad backup import locks the user out until storage is edited by hand. No path through the UI was found that writes a `null` entry, so likelihood is low.
- **Root cause:** `BabinRentals-StickerApp.jsx:194` accepts any array; entries are read without a guard (for example `PrintView.jsx:978`, `jobPlanner.js:139-145`).
- **Proposed fix:** filter the restored queue to objects with an `item`, tell the user how many lines were dropped, and make sure the error boundary covers the shell.
- **Regression test:** load the app with `[null]` in storage; assert the Print page renders with an empty queue and a notice.
- **Effort:** S. **Confidence:** high. **Evidence:** `r2-ui-E10-null-entry.png`, `r2-15-null-entry.cjs`.

### QPA-06 — Damaged queue values are silently replaced: unknown size prints as 70 x 30 mm, bad quantities print 1
- **Priority:** P2. **Type:** silent substitution. **Commit:** `f621d49`.
- **Reproduce:** stored entries with `templateId: "zz9"`; `qty: 0`; `qty: "abc"`; `qty: -5`; `qty: 2.7`.
- **Expected:** a blocked line with a reason, or a visible notice.
- **Actual:** `zz9` prints as Studio Flagship 70 x 30 mm (measured 69.999 x 29.997). Quantities print 1, 1, 1 and 2. Job status "Ready", nothing said. The stored values stay as they were.
- **Impact:** a label of the wrong physical size, or the wrong count, without notice.
- **Root cause:** `tokens.ts:671-674` (`resolveTemplateId` falls back to `t3`); `jobPlanner.js:139-141` (`entryCount`).
- **Proposed fix:** in `planJob`, add an error for a template id that is neither built-in, legacy nor custom, and for a quantity that is not a whole number from 1 to 500.
- **Regression test:** `planJob([{ templateId: "zz9", ... }])` has `ok === false` with a reason naming the line.
- **Effort:** S. **Confidence:** high. **Evidence:** `r2-history-errors-4400.json` (E5, E6, E7, E7b).

### QPA-07 — Cut guides switched on for a sheet keep printing on roll labels, where the switch is hidden
- **Priority:** P2. **Type:** guides in the print document. **Commit:** `f621d49`.
- **Reproduce:** A4, press "Cut Guides OFF" so it reads ON. Change Paper Format to Thermal Roll. Print.
- **Expected:** no cut guides on a roll, or a visible switch.
- **Actual:** all 42 roll labels carry the dashed grey guide border. The Cut Guides control is not shown for a roll.
- **Impact:** a dashed frame printed at the edge of every die-cut roll label.
- **Root cause:** `PrintView.jsx:2169` and `2142` pass `showCutMarks` for roll labels; the toggle sits inside `paperSize !== "Roll"` (`1663-1728`).
- **Proposed fix:** pass `showCutMarks && paperSize !== "Roll"`, or clear the state when the paper changes.
- **Regression test:** end-to-end: guides on, switch to roll, assert no dashed border in the roll print document.
- **Effort:** S. **Confidence:** high. **Evidence:** `r2-geo-a4-cutguides-then-roll.html` (42 dashed borders) against `r2-geo-roll.html` (0).

### QPA-08 — Barcodes on black and yellow labels can print below the app's own 0.25 mm bar limit
- **Priority:** P2. **Type:** print quality. **Commit:** `f621d49`.
- **Reproduce:** `tsq` (40 x 40 mm), barcode, SKU `FX3-01`, colour black or yellow.
- **Expected:** bars at or above `SCANNABLE_BAR_MM` (0.25 mm), or a QR instead.
- **Actual:** bars 0.239 mm. On white the same label is 0.254 mm. No warning (the planner's sheet limit is 0.19 mm).
- **Impact:** a barcode finer than the size the code comments say failed on the shop's scanner.
- **Root cause:** `codeGeometry.js:179-187` (`labelBarcodeSlot`) does not subtract the white panel's side padding that `StickerRender.jsx:144` adds on coloured labels.
- **Proposed fix:** take the theme into `labelBarcodeSlot` and subtract twice the panel padding.
- **Regression test:** for every template and colour, assert rendered bar width at or above 0.25 mm whenever a barcode is drawn.
- **Effort:** S. **Confidence:** high on the measurement. **Evidence:** `r2-barcode.json`.

### QPA-09 — During a selection job the quantity, numbering, edit and remove controls disappear with no reason given
- **Priority:** P2. **Type:** usability. **Commit:** `f621d49`.
- **Reproduce:** queue three lines, tick one, "Prepare selected rows (1)".
- **Expected:** controls stay visible but disabled, with the reason, or a line says they are locked.
- **Actual:** the row shows only thumbnail, name, SKU and size. No stepper, no quantity box, no Numbering, no "Edit this label", no remove, no tick box. The texts shown are "Selected-label job · remaining queue unchanged" and "Printing selected labels only · original queue retained"; neither says editing is locked, though "Back to full queue" is offered in the next card.
- **Impact:** the operator sees controls vanish and may think the queue is broken.
- **Root cause:** `PrintView.jsx:1257`, `1321`, `1331`, `1344` render the controls only when `!selection`.
- **Proposed fix:** keep the controls, disabled, with one line: "Quantities are locked while a selection is prepared. Back to full queue to edit."
- **Regression test:** in a selection job, assert the quantity input exists, is disabled, and has an accessible description.
- **Effort:** S. **Confidence:** high. **Evidence:** `r2-ui-B1-selection.png`, `r2-queue-ui-4400.json` (B1).

### QPA-10 — A queue line keeps its own copy of the item and prints it even when the Library record changed or is gone
- **Priority:** P2. **Type:** stale data. **Commit:** `f621d49`.
- **Reproduce:** store a queue line for item id `a1` with SKU `OLD-SKU-01` and a Library where `a1` now has SKU `NEW-SKU-01`; or a line whose item id is not in the Library.
- **Expected:** a notice that the line differs from the Library, with a choice to refresh or keep.
- **Actual:** "Ready: 1 label on 1 sheet"; the label and its QR carry `OLD-SKU-01` (or `GONE-01`). No notice.
- **Impact:** a sticker with an outdated SKU can be printed after the Library was corrected.
- **Root cause:** hypothesis from the seeded state: queue entries embed `item`, and no code was found that updates queue lines when a Library item is edited or deleted. Editing an item in the Library through the UI and then checking the queue was NOT RUN.
- **Proposed fix:** compare each line's `item.id` with the Library in `planJob` (it already receives `items`) and warn on a missing id or a changed SKU or name.
- **Regression test:** `planJob` with a line whose id maps to a different SKU returns a warning naming both SKUs.
- **Effort:** M. **Confidence:** medium. **Evidence:** `r2-history-errors-4400.json` (E4), `r2-15-null-entry.cjs`, `r2-ui-E10-stale-snapshot.png`.

### QPA-11 — Every label is printed with an edge outline, which also eats into the Micro Tag quiet zone
- **Priority:** P2. **Type:** guide in the print document. **Commit:** `f621d49`.
- **Reproduce:** print any sheet or roll job with cut guides off and vinyl cutter marks off.
- **Expected (per the audit brief):** no preview guides in the print document unless cut marks are chosen.
- **Actual:** all 42 labels carry a 1 px (0.26 mm) outline: grey `#BBBBBB` on white, `#3A3A3A` on black, black on yellow. It is removed only in vinyl cutter mode. On a white `t1` the outline sits 1.62 modules from the QR squares; the app's own geometry assumes 2.3.
- **Impact:** on pre-cut sticker sheets and die-cut rolls a frame prints at, or just off, the label edge. On plain sheets cut by hand it is useful, so this may be intended; the source comment calls it an on-screen aid.
- **Root cause:** `StickerRender.jsx:274-276` (`outline` default true); `PrintView.jsx:746` passes `outline={!cutterMode}`; roll labels at `2161-2173` pass nothing.
- **Proposed fix:** decide per stock: off for die-cut stock and rolls, optional for plain sheets, and include it in the quiet-zone calculation when on.
- **Regression test:** roll print document contains no label border; `t1` quiet zone measured in the markup is at or above the target.
- **Effort:** S. **Confidence:** high on the observation, low on the intent. **Evidence:** `r2-geo-a4-portrait.html`, `r2-geo-roll.html`, `r2-qr-quality.json`.

### QPA-12 — Quiet zone on every label under 25 mm is below the 4-module requirement
- **Priority:** P3. **Type:** print quality, known compromise. **Commit:** `f621d49`.
- **Measured:** `t1` 1.62 (white) and 2.54 (black, yellow); `t1l` and `tc` 2.34 to 2.86; `t2` 2.09 to 3.02. Labels 25 mm and taller: 4.01 to 5.15.
- **Expected:** at least 4 modules (the brief, and ISO/IEC 18004).
- **Impact:** unknown until the printed-scan test is done. All of these decoded in software.
- **Root cause:** `codeGeometry.js:25`, `54-56` target 2 modules under 25 mm by design; white `t1` misses even that because of QPA-11.
- **Proposed fix:** complete the printed-scan test on the shop's scanners and record the result per size; if any size fails, enlarge its code box or give it a larger margin.
- **Regression test:** geometry test asserting measured quiet zone at or above the target for every template, colour and payload length.
- **Effort:** M. **Confidence:** high on the numbers. **Evidence:** `r2-qr-quality.json`, `r2-qr-cases-4400.json`.

### QPA-13 — A saved product link that is not accepted is dropped without a word; the permanent token link is never encoded
- **Priority:** P3. **Type:** silent fallback, documentation mismatch. **Commit:** `f621d49`.
- **Reproduce:** items with `qr_url` set to `not a url`, a link on another host, an `http:` link, or `https://babinrentals.com/items/ITEMS-01`, on a 25 mm or taller label.
- **Expected:** a notice that the link was not used, and why.
- **Actual:** the QR holds the bare SKU; job status says nothing. Separately, no setting or item state in this run produced a `/e/<token>` payload, although `qrIdentity.js:3-4` describes that as the default.
- **Impact:** a phone scan of such a sticker shows a bare code instead of opening the product page, and nobody is told before printing.
- **Root cause:** `tokens.ts:523-546`, `qrIdentity.js:328-350`, `356-380`.
- **Proposed fix:** a planner warning listing lines whose saved link was rejected; correct the header comment or wire the token payload.
- **Regression test:** `planJob` with an `/items/` link on `t3` returns a warning.
- **Effort:** S. **Confidence:** high. **Evidence:** `r2-qr-cases-4400.json` (cases `url-invalid`, `url-other-origin`, `url-items-route`, `url-http`).

### QPA-14 — "Save numbering" reports success when nothing changed, and the numbering fields are hidden until a box is ticked
- **Priority:** P3. **Type:** usability. **Commit:** `f621d49`.
- **Reproduce:** press "Numbering" on a line. The panel shows one tick box, "Number each unit", plus Save and Cancel. Press "Save numbering" without ticking.
- **Actual:** toast "Numbering updated. Review the generated codes before printing." while `sequenceConfig` stays `{ enabled: false }`. Start number and padding appear only after ticking.
- **Expected:** show the fields disabled with a hint, and say "No change" when nothing changed.
- **Root cause:** `PrintView.jsx:693-704`, `1449-1479`.
- **Proposed fix:** as above.
- **Regression test:** saving an unchanged numbering form shows no success toast.
- **Effort:** S. **Confidence:** high. **Evidence:** `r2-ui-A5-numbering-closed.png`, `r2-queue-ui-4400.json` (A5).

### QPA-15 — The 45 x 15 mm label with a barcode cuts off its last text line
- **Priority:** P3. **Type:** clipping. **Commit:** `f621d49`.
- **Reproduce:** `t1l`, barcode, SKU `000123`, "codes on small labels" on.
- **Actual:** the website line runs past the bottom edge of the label and is cut through the letters.
- **Expected:** the line fits or is left out.
- **Root cause:** `StickerRender.jsx:836-868`: SKU, 4 mm barcode, phone and website in a 12 mm column.
- **Proposed fix:** drop the website line when a barcode is drawn on this size.
- **Regression test:** text-fit audit for `t1l` with a barcode: no element extends past the label box.
- **Effort:** S. **Confidence:** high (one SKU tried). **Evidence:** `shot-bcl-t1l-000123.png`.

### QPA-16 — The category badge prints on the 100 x 45 mm label only, although the setting is on for all
- **Priority:** P3. **Type:** export parity with the setting. **Commit:** `f621d49`.
- **Observed:** with `showCategoryBadge` on (the default), label text on `t4` starts with "CAMERA"; `t1`, `t1l`, `t2`, `t2x`, `t2l`, `t2m`, `t3`, `tc`, `tsq`, `tcr`, `tov` with a QR print no category word or icon.
- **Expected:** the badge where the setting says so, or a setting labelled as applying to large labels only.
- **Root cause:** the side-logo layout (`StickerRender.jsx:602-687`) and the compact layouts draw no `TypeBadge`.
- **Proposed fix:** confirm the approved layout; then either add the badge or reword the setting.
- **Regression test:** snapshot of each template with the setting on and off.
- **Effort:** S to M. **Confidence:** high on the observation, low on the intent. **Evidence:** label text in `r2-qr-cases-4400.json`.

### QPA-17 — `exportJobBundle` can leave printing and exporting locked (latent)
- **Priority:** P3. **Type:** latent defect, source only. **Commit:** `f621d49`.
- **Observed in source:** `PrintView.jsx:891-897` sets `dispatchLock.current = true` and `setExporting(true)`, then returns on `plan?.previewOnly` before the `try/finally` that clears them.
- **Reach:** `previewOnly` is true only with `customGeometryProof`, which `PrintView` never passes, so this cannot happen today. Not reproduced.
- **Proposed fix:** move the check above the lock.
- **Regression test:** unit test of the handler with a preview-only plan; a following print is not blocked.
- **Effort:** S. **Confidence:** medium.

### QPA-18 — Clearing the queue cannot be undone
- **Priority:** IDEA. **Commit:** `f621d49`.
- **Observed:** "Clear queue" asks "Remove 30 queue entries (30 labels)?" and then empties the queue. Removing one line offers Undo for 6 seconds; clearing offers none.
- **Proposed:** the same Undo bar after a clear.
- **Effort:** S. **Evidence:** `r2-ui-C3-clear-dialog.png`, `r2-queue-ui-4400.json` (C3).

## 6. NOT RUN

- Physical print on any printer, and measurement with a ruler.
- Phone camera and handheld scanner reads of printed labels, on any colour or size.
- Thermal printer output (dot rounding at 203 or 300 dpi, black fill).
- Vinyl cutter registration and cut accuracy.
- The desktop app: `print:html` in `electron/main.cjs`, the system print dialog and its cancel result, "Save print-ready PDF", the job bundle zip. Source note only: `main.cjs:256-262` passes no page size, margins or scale to `webContents.print`, so the result depends on the dialog's settings.
- Partly used sheet (re-fed and trimmed) through the UI.
- Roll with labels side by side.
- Designer preview against the print document.
- Editing or deleting an item in the Library through the UI and then checking the queue (QPA-10 used seeded storage).
- The defect reproductions on the PR #92 build.
- A3 and Letter runs used the same queue as A4; no A3-only or Letter-only label mix was tried.

## 7. Carried over from the earlier run, not re-verified here

These are in `findings-qr-print.prior-run.md`. This run did not observe them, so treat them as unconfirmed:

- `saveMediaProfiles` ignoring a failed save while showing "Saved stock".
- `planJob` allowing an empty or invalid Custom URL QR (blank code, warning only).
- `validateQrPrintability` and the designer's QR panel disagreeing with the renderer on size presets.
- `jobPlanner` and `StickerRender` disagreeing on `hasContents` for `tsq`.
- `checkReuse` refusing a 160 x 100 mm trimmed piece.
- `StockProfileEditor` showing no field error for dpi.
- The selection-row React key and the `462d1d6` branch note.

Re-observed in this run and reported above: non-ASCII barcode stripping (QPA-01, now shown to produce another item's SKU), the roll paper mismatch (QPA-04), cut guides on roll (QPA-07).
