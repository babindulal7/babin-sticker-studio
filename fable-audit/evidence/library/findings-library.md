# Library, import and data-integrity audit

- Baseline: `main` at commit `f621d49` (worktree, read-only). Built app at `http://127.0.0.1:4400/` (browser mode, `localStorage`).
- Date: 2026-12-16. Hardware: Windows 11, Intel i5-1145G7, 16 GB. Other test jobs ran on the machine at the same time, so every timing is an upper bound.
- Browser: Chromium 1255 (Playwright), viewport 1440 x 900, fresh context per case.
- All data is synthetic. Nothing was fixed. Evidence files are in this folder; input files are in `inputs/`.
- Electron desktop storage was not exercised. Every storage statement below is for browser mode only.

Counts: P0 3, P1 2, P2 9, P3 7, IDEA 1.

Note: these LIB-* IDs come from this audit run. They do not match the LIB-* IDs already in `fable-audit/FABLE_FINDINGS.md`. They must be reconciled before the register is final.

How to re-run:

| Script | What it does | Output |
|---|---|---|
| `gen-inputs.cjs` | builds every input file | `inputs/*` |
| `logic.audit.test.js` (+ `vitest.config.mjs`) | pure logic, run from the worktree with `npx vitest run --root <this folder> --config <this folder>/vitest.config.mjs` | `logic-results.json`, `export-sample.csv` |
| `ui-import.cjs` | each `inputs/NN-*` file through the real import UI | `ui-import-results.json`, `ui-import-digest.txt`, `shots/imp-*.png` |
| `ui-library.cjs` | library operations and re-import integrity | `ui-library-results.json`, `ui-library.log`, `shots/lib-*.png` |
| `ui-crash.cjs` | huge quantity crash and recovery | `ui-crash-results.json`, `shots/crash-*.png` |
| `ui-misc.cjs`, `xlsx-numeric.cjs` | numeric workbook cells, category guess, bulk design | `ui-misc-results.json`, `xlsx-numeric-results.json`, `shots/misc-*.png` |
| `perf.cjs`, `perf2.cjs` | library timings at 100 / 1,000 / 5,000 | `perf-results.json`, `perf2-results.json`, `*.log` |
| `ui-perf-import.cjs A/B/C` | 5,000-row import timing, quota, backup round trip | `ui-perf-import-results-A/B/C.json`, `backup-roundtrip.json` |

## 1. Checks

| # | Case | Input | Result | Evidence | Note |
|---|---|---|---|---|---|
| 1 | SKU and serial with leading zeros, CSV | `01-leading-zeros.csv` | PASS | ui-import-results.json | `00123`, `007`, `0000`, serial `000456` stored as text |
| 2 | Leading zeros to queue and rendered label | paste in `ui-library.cjs` step C | PASS | ui-library-results.json, shots/lib-C-queue-leading-zeros.png | label text shows `00123` and `007`. QR payload not decoded (other auditor's area) |
| 3 | Leading zeros, XLSX text cell and `000` number format | `30-inventory.xlsx` | PASS | ui-import-results.json | `00123` and `007` kept |
| 4 | Numeric XLSX cells of 12 or more digits | `30-inventory.xlsx`, `34-numeric-barcodes.xlsx` | FAIL | ui-misc-results.json, xlsx-numeric-results.json, shots/misc-numeric-barcodes-preview.png | LIBA-01 |
| 5 | SKUs differing only by case | `02-sku-case.csv` | PASS (by design) | ui-import-results.json | treated as one SKU, warned, later rows unticked. See LIBA-21 |
| 6 | Unicode names (Devanagari, accents, emoji), UTF-8 | `03-unicode.csv` | PASS | ui-import-results.json | stored and searchable |
| 7 | UTF-16 LE with BOM | `18-utf16le.csv` | PASS | ui-import-results.json | |
| 8 | Windows-1252 CSV (Excel "CSV (Comma delimited)") | `17-cp1252.csv` | FAIL | ui-import-results.json, shots/imp-17-* | LIBA-05 |
| 9 | Commas, quotes, newlines, ampersand, HTML in quoted fields | `04-quoted.csv` | PASS | ui-import-results.json | shown as text, no HTML rendering |
| 10 | Formula cells (`=`, `+`, `-`, `@`) on import | `05-formula.csv` | PASS | ui-import-results.json | stored as plain text |
| 11 | Missing name, missing SKU, blank rows | `06-missing-required.csv` | PASS | ui-import-results.json | "Row N: Missing Item Name"; blank SKU gets a made SKU with a "New SKU" chip |
| 12 | Quantity zero, negative, text, fraction, scientific, huge | `07-quantities.csv` | FAIL | ui-import-results.json, shots/imp-07-quantities.csv-done.png, ui-crash-results.json | LIBA-02, LIBA-08 |
| 13 | Copies column: 0, negative, 99999, text, blank, 500 | `22-copies.csv` | PASS | ui-import-results.json | bad cells rejected per row with a clear message; 504 labels queued |
| 14 | Duplicate SKUs in file and against library | `08-dups-in-file.csv` | PASS | ui-import-results.json | warning, acknowledgement needed, first row wins |
| 15 | Repeated SKU with distinct serials | `09-sku-serials.csv` | FAIL | ui-library-results.json (F_tickDuplicateRow), shots/lib-F-dups-ticked.png | LIBA-07 |
| 16 | Product URLs: valid, http, `javascript:`, garbage, credentials, 4,000 chars | `10-urls.csv` | FAIL (feedback) | ui-import-results.json | unsafe ones are dropped, which is right, but silently. LIBA-14. The `data:` row in this file was malformed by the generator and is not counted |
| 17 | BOM | `11-bom.csv` | PASS | ui-import-results.json | |
| 18 | CRLF and LF | `12-crlf.csv` | PASS | ui-import-results.json | |
| 19 | Semicolon and tab delimiters (file and paste) | `13-semicolon.csv`, `14-tab.csv` | PASS | ui-import-results.json, logic-results.json | pipe-delimited paste is not split (logic-results.json `paste.pipe`) |
| 20 | Empty file, header-only file | `15-empty.csv`, `16-header-only.csv` | PASS | ui-import-results.json | "CSV file contains no data rows." for both |
| 21 | Unterminated quote, ragged rows | `19-unterminated-quote.csv`, `20-ragged.csv` | FAIL | ui-import-results.json | LIBA-06 |
| 22 | Header auto-mapping, standard / Booqable / Babin OS headers | logic harness | PASS | logic-results.json `autoMap` | |
| 23 | Header auto-mapping, common synonyms | `21-alt-headers.csv` | FAIL (polish) | ui-import-results.json | LIBA-15 |
| 24 | No name column | `26-no-name-col.csv` | PASS | ui-import-results.json | "Match Item Name to continue." |
| 25 | Whitespace padding | `27-whitespace.csv` | PASS | ui-import-results.json | trimmed. An inner tab in a name is kept |
| 26 | XLSX import, empty workbook, wrong extension | `30`, `31`, `32` | PASS | ui-import-results.json | only the first sheet is read, with no notice (LIBA-18) |
| 27 | Text file renamed `.xlsx` | `33-fake.xlsx` | FAIL (polish) | ui-import-results.json | LIBA-18 |
| 28 | Paste import through the UI | `ui-library.cjs` steps C to F | PASS | ui-library-results.json | |
| 29 | Re-import of identical data keeps name, id, isPrinted, notes | `23-reimport-samples.csv`, step D | PASS | ui-import-results.json, ui-library-results.json | |
| 30 | Re-import keeps existing QR URLs | step D, three QR modes | FAIL | ui-library-results.json (D_*), shots/lib-D-reimport-preview-*.png, logic-results.json | LIBA-03 |
| 31 | Re-import that renames a printed, queued item | `24-reimport-rename.csv`, step E | FAIL | ui-library-results.json (E_*), shots/lib-E-* | LIBA-04 |
| 32 | Re-import and saved designs | none | NOT RUN | | see section 4 |
| 33 | Editing one item does not alter another | step B | PASS | ui-library-results.json (B_editOneDoesNotAlterOthers) | only the edited item changed |
| 34 | Search: SKU, partial, case, serial, Devanagari, regex characters | step B | PASS | ui-library-results.json (B_search) | notes are not searched (LIBA-22) |
| 35 | Sort SKU A to Z with numeric SKUs | step B | PASS | ui-library-results.json (B_sortSkuAsc) | 9, 009, 10, 00123: numeric collation |
| 36 | Category chips, unknown category | step B | PASS | ui-library-results.json (B_categoryChips) | `Drones` gets its own chip |
| 37 | Category guess when the category is blank | paste in `ui-misc.cjs` | FAIL | ui-misc-results.json, shots/misc-category-guess-preview.png, logic-results.json | LIBA-13 |
| 38 | Selection across search / filter | step B | PASS (by design) | ui-library-results.json (B_selection) | a hidden row is dropped from the selection and stays dropped |
| 39 | Selection across page change and reload | step B | FAIL (polish) | ui-library-results.json | lost in both cases. LIBA-17 |
| 40 | Select all with more rows than are rendered | `perf2.cjs` | PASS | perf2-results.json | "5000 selected", delete dialog says "Delete 5000 items?" |
| 41 | Bulk "Design N selected" | `ui-misc.cjs` | PASS | ui-misc-results.json, shots/misc-bulk-design.png | Designer opens with both items |
| 42 | Delete: confirmation and undo | step B | PASS / FAIL | ui-library-results.json (B_delete), shots/lib-B-delete-dialog.png | confirmation yes, undo no. LIBA-17 |
| 43 | Empty library state | step A | PASS | shots/lib-A-empty.png | "No items yet." with Add and Import actions |
| 44 | Inline name / category / units edit in the table | none | NOT RUN | | |
| 45 | CSV export neutralises formulas | step I, logic harness | PASS | export-ui-download.csv, export-sample.csv | `'` prefix on `= + - @` and tab |
| 46 | CSV export then re-import is lossless | logic harness | FAIL | logic-results.json `exportRoundTrip` | LIBA-12 |
| 47 | Backup export then Replace restore, items identical | `ui-perf-import.cjs C` | PASS | ui-perf-import-results-C.json, backup-roundtrip.json | deep-equal, with leading zeros, Devanagari, emoji, newline |
| 48 | Backup merge keeps local identity | logic harness | FAIL (polish) | logic-results.json `backupMerge` | LIBA-19 |
| 49 | Library usable at 5,000 items | `perf.cjs`, `perf2.cjs` | PASS at first paint, FAIL after scrolling | perf-results.json, perf2-results.json | LIBA-09 |
| 50 | Import preview of 5,000 rows | `ui-perf-import.cjs A` | PASS (slow) | ui-perf-import-results-A.json | about 3 s. LIBA-10 |
| 51 | Storage quota in browser mode | `big-18000.csv` | FAIL | ui-perf-import-results-B.json, shots/quota-18000-* | LIBA-11 |
| 52 | Electron desktop file storage at 5,000 items | none | BLOCKED | | out of reach in this audit |

## 2. Timings

Three samples each. Milliseconds unless stated. Library seeded through `localStorage` key `babin_sticker_items` before load.

| Measure | 100 items | 1,000 items | 5,000 items |
|---|---|---|---|
| Navigation start to first library rows | 573 / 497 / 489 | 479 / 778 / 692 | 1,097 / 836 / 775 |
| Search: value set to one filtered row | 71 / 68 / 87 | 76 / 207 / 81 | 121 / 96 / 110 |
| Typing 9 characters to one filtered row | 298 / 296 / 296 | 318 / 694 / 535 | 524 / 485 / 512 |
| Select all | 86 / 83 / 56 | 79 / 85 / 96 | 97 / 108 / 119 |
| DOM rows after load | 100 | 100 | 100 |
| DOM rows after scrolling to the end | 100 | 1,000 | 5,000 |
| DOM nodes after scrolling to the end | 10,727 | 104,369 | 520,560 |
| Heap after load (MB) | 16.9 / 16.8 / 16.9 | 19.5 / 19.4 / 19.4 | 19.9 / 19.9 / 19.9 |
| Heap with every row mounted (MB) | 19.4 / 15.1 / 15.1 | 139.7 / 85.0 / 142.1 | 810.7 / 666.0 / 578.4 |
| Frame time while scrolling, every row mounted, median | 16.7 / 16.7 / 16.7 | 67.2 / 46.7 / 48.3 | 340.3 / 215.8 / 147.4 |
| Last "load 100 more" steps | none | 596 to 810 | 1,968 to 3,704 |
| Search with every row mounted | 84 / 124 / 75 | 995 / 976 / 908 | 7,491 / 5,066 / 5,255 |
| Saved items size (characters) | 34,045 | 341,551 | 1,712,212 |

The list is not virtualised and not paginated. It renders 100 rows, then appends 100 more each time the scroll nears the end, and never removes any (`LibraryView.jsx:393`, `439-441`, `575-580`). Each row is about 104 DOM nodes.

Import of `big-5000.csv` (5,000 rows, 3 samples):

| Measure | Samples |
|---|---|
| File chosen to mapping step | 87 / 70 / 79 |
| "Analyze & Preview" to preview rendered | 3,126 / 2,875 / 3,009 |
| Preview rows in the DOM | 5,000 (110,208 DOM nodes) |
| Heap at preview (MB) | 59.3 / 59.2 / 59.2 |
| Untick one row to updated count | 503 / 390 / 479 |
| Preview search to one row | 254 / 183 / 211 |
| Confirm to success message | 787 / 645 / 548 |
| `analyzeImport` alone, in node, 5,000 rows against 5,000 items | 27.5 / 20.7 / 34.1 |
| Saved items size after import (characters) | 1,679,240 |
| `big-18000.csv`, file chosen to preview (1 sample) | 10,648 |

## 3. Findings

### LIBA-01 (P0, data corruption / wrong SKU) Numeric Excel cells of 12 or more digits are imported in scientific notation

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: Import, choose `inputs/34-numeric-barcodes.xlsx` (SKU cells are numbers `4006381333931`, `4006381444042`, `4006389999999`; serial cells are 15-digit numbers), Analyze & Preview.
- Expected: the SKUs and serials as written in the sheet.
- Actual: SKUs become `4.00638E+12`, `4.00638E+12`, `4.00639E+12`. The first two now collide, so the second item is flagged "Duplicate SKU", unticked and not imported. The serial becomes `4.00638E+14`. Nothing says a value was changed. `xlsx-numeric-results.json` shows the cut-off: 11 digits are kept, 12 or more are rewritten.
- Impact: barcode numbers (EAN-13, UPC-A) and long numeric serials stored as numbers in Excel print as a wrong SKU, and distinct items merge into one.
- Root cause: `src/utils/importRows.js:32` reads cells with `sheet_to_json(sheet, { raw: false })`, which returns Excel's General display text.
- Proposed fix: for numeric cells with General format, take the raw number and write it as a full integer string; keep formatted text only where a number format is set (the `000` case).
- Regression test: a workbook with a 13-digit numeric SKU must import as the same 13 digits; two SKUs that differ after the sixth digit must stay two rows.

### LIBA-02 (P0, crash from imported data) A large quantity value takes the Library down, and it stays down after reload

- Commit: f621d49. Confidence: high for 4,294,967,296 and above. Effort: S.
- Reproduction: Import, paste `Item Name<TAB>SKU<TAB>Quantity` / `Synthetic Battery Pack<TAB>BAT-HUGE<TAB>99999999999`, Analyze, Confirm. Also `inputs/07-quantities.csv`.
- Expected: the row is refused, as a bad Copies cell is ("must be a whole number from 1 to 500").
- Actual: toast "Successfully processed 1 equipment item(s)", then the Library shows "Something went wrong". Console: `RangeError: Invalid array length`. "Try again" and a page reload both leave it crashed, because the value is saved. Print Queue, Designer, Import and Production still open. The only way back found: import the same SKU again with a sane quantity. With `4294967295` the preview step stopped responding and the Confirm click timed out after 30 s (observed once; cause not confirmed). With `2000000` the Library works but one search took 2.9 s.
- Impact: one mis-mapped column (a barcode or phone number mapped to Quantity) locks the operator out of the Library with no hint of the cause.
- Root cause: `src/utils/importUtils.js:64-70` passes any digit string through; `src/utils/itemUnits.js:36-43` builds `Array.from({ length: quantity })` for every row render.
- Proposed fix: validate quantity in `analyzeImport` with the same 1 to 500 rule as `skuChangeError` (`itemUnits.js:146`) and mark the row invalid; clamp in `unitsOf` as a second guard.
- Regression test: `analyzeImport` with quantity `99999999999` returns an invalid row; `unitsOf({ quantity: "99999999999" })` does not throw.

### LIBA-03 (P0, silent data loss) Re-import erases QR URLs of existing items while the preview says "Identity & data identical"

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: library holds an item with `qr_url` `http://legacy.example/a7s3` and one with `https://shop.example/items/00123` (seed in `ui-library.cjs`, `base`). Import a sheet with only Item Name and SKU for the same items.
  - Default mode ("Assign permanent dual-purpose QR links") or "Use mapped QR URL": the `http://` URL is replaced by an empty string.
  - "No QR links, SKU only (Legacy)": every matched item's URL is emptied, including the `https://` one on a printed item.
- Expected: as the upload page promises ("print history, and custom notes are strictly preserved") and as `tests/importUtils.test.js:131-161` asserts, a blank cell never erases a saved value.
- Actual: all rows show "Unchanged" and "Identity & data identical", the toast reports success, and the URLs are gone (`ui-library-results.json`, `D_reimportIdentical_*`).
- Impact: the stored link for each matched item is lost with no warning and no undo. What the printed QR then encodes was not checked here.
- Root cause: `src/components/import/ImportView.jsx:346-356`. The mode handling runs over every preview row, and a matched row is a copy of the existing item, so its existing `qr_url` is validated or blanked as if it came from the sheet.
- Proposed fix: apply the URL rules only to values that came from the mapped column of a new or changed row; leave existing values alone, or show the removal in the diff.
- Regression test: component test: re-import in each of the three modes and assert `qr_url` is unchanged for rows whose sheet cell is blank.

### LIBA-04 (P1, integrity) Import changes the name and SKU of a printed, queued item with none of the guards the edit dialog applies

- Commit: f621d49. Confidence: high. Effort: M.
- Reproduction: fresh app, queue `CAM-FX3-01` (printed sample), then paste `Item Name<TAB>SKU<TAB>Category` / `RENAMED FX3 KIT<TAB>cam-fx3-01<TAB>Lens` (`ui-library.cjs` step E; `inputs/24-reimport-rename.csv` is the file equivalent).
- Expected: the same rules as Library edit (`LibraryView.jsx:1874-1896`, `itemUnits.js:161-163`): refuse a SKU change while labels are queued, and mark a printed item for reprint.
- Actual: the item becomes `cam-fx3-01` / `RENAMED FX3 KIT` / `Lens`, still "Printed", no `needsReprint`. The queue entry still holds `CAM-FX3-01` and the old name, and the Print Queue shows the old text (`ui-library-results.json`, `E_*`). The diff does list the three changes.
- Impact: the next print run prints the old name, and the library says the item is printed although the sticker on the shelf has the old name and casing.
- Root cause: `src/utils/importUtils.js:298-309` merges any non-empty cell; `ImportView.jsx:357-373` writes items without touching queue snapshots or `needsReprint`.
- Proposed fix: on import, refresh queued snapshots for changed items (or block the row), set `needsReprint` when a printed item's name or SKU changes, and do not treat a case-only SKU difference as a change.
- Regression test: import a rename for a queued, printed item; assert the queue entry and the reprint flag.

### LIBA-05 (P1, data corruption) A Windows-1252 CSV is imported with broken characters and no warning

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: import `inputs/17-cp1252.csv` (what Excel on Windows writes for "CSV (Comma delimited)").
- Expected: `Café Lumière Fresnel`, or a message that the file is not UTF-8.
- Actual: `Caf� Lumi�re Fresnel` and note `r�sum�` are shown in the preview as normal rows and saved.
- Impact: any accented name from a default Excel CSV is stored and printed wrong.
- Root cause: `ImportView.jsx:285-295` calls `Papa.parse(file)` with no encoding check.
- Proposed fix: read the bytes, try strict UTF-8 (`TextDecoder` with `fatal: true`), fall back to windows-1252 and say so in the mapping step.
- Regression test: parse the fixture bytes and assert no U+FFFD in any value.

### LIBA-06 (P2, reliability) Malformed CSV is imported without any warning

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: import `inputs/19-unterminated-quote.csv` (3 data rows, one opening quote never closed) and `inputs/20-ragged.csv`.
- Expected: a message naming the row with the problem.
- Actual: the three rows become one item whose name is the rest of the file, with a made-up SKU `LGT-BQ1-01`. In the ragged file the extra cells are dropped and the short row is imported with blanks. PapaParse reports `MissingQuotes`, `TooManyFields`, `TooFewFields` (`logic-results.json`), and the app ignores them.
- Root cause: `ImportView.jsx:288-293` and `importRows.js:13-21` never read `errors`.
- Proposed fix: surface parser errors in the mapping step, with row numbers; block on `Quotes` errors.
- Regression test: `parsePastedRows` on the unterminated-quote text returns an error.

### LIBA-07 (P2, usability / data loss) Rows that repeat a SKU with different serials cannot be imported, and ticking them does nothing

- Commit: f621d49. Confidence: high. Effort: M.
- Reproduction: import `inputs/09-sku-serials.csv` (three FX6 rows, serials SN-1001 to SN-1003), acknowledge duplicates, tick rows 2 and 3.
- Expected: either three units under one SKU, or a clear statement that only one row per SKU can ever be imported.
- Actual: all three boxes show ticked, the button still says "Confirm Safe Merge (1 items)", one item is saved with SN-1001, quantity 1. SN-1002 and SN-1003 are dropped with no message.
- Root cause: `importUtils.js:348-359` keeps the first selected row per SKU; `ImportView.jsx:240` lets the other boxes be ticked anyway.
- Proposed fix: disable the boxes of later duplicates, or offer "combine into N units with these serials".
- Regression test: preview with duplicate rows; later rows' checkboxes are disabled or the count follows them.

### LIBA-08 (P2, validation feedback) Bad quantity cells are changed or stored as typed, with no message

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: import `inputs/07-quantities.csv`; `ui-library.cjs` step H.
- Actual: `0` becomes 1, `2.5` becomes 1, `1e5` becomes 1, `-5` and `abc` are stored as typed and shown as 1 unit, `99999` is stored and shown as 99,999 units although the edit dialog allows 1 to 500. Every row reads "Will add to library".
- Root cause: `importUtils.js:64-70`.
- Proposed fix: one quantity rule shared with the edit dialog; report a bad cell as the Copies column does.
- Regression test: table test over these inputs.

### LIBA-09 (P2, performance) The Library keeps every scrolled row mounted

- Commit: f621d49. Confidence: high (measured). Effort: M.
- Reproduction: seed 5,000 items (`perf2.cjs`), scroll to the end, then search.
- Actual: 520,560 DOM nodes, 578 to 811 MB heap, median frame 147 to 340 ms, each further 100 rows takes 2 to 3.7 s, a search takes 5 to 7.5 s. At 1,000 items: 104,369 nodes, about 1 s per search. Before any scrolling the Library is fast at all sizes (see table).
- Root cause: `LibraryView.jsx:393`, `439-441`, `575-580`: the render limit only grows; about 104 nodes per row.
- Proposed fix: window the rows (virtual list), or page them.
- Regression test: with 5,000 items and the list scrolled to the end, DOM row count stays under a fixed bound.

### LIBA-10 (P2, performance) The import preview renders every row

- Commit: f621d49. Confidence: high (measured). Effort: M.
- Reproduction: import `inputs/big-5000.csv`.
- Actual: 5,000 table rows (110,208 nodes), about 3 s to appear, 0.4 to 0.5 s for each tick of a checkbox. 18,000 rows took 10.6 s. The analysis itself is about 30 ms.
- Root cause: `ImportView.jsx:774` maps all `shownRows`; `rowsToImport`, the filter counts and the visible rows are recomputed on every state change (`ImportView.jsx:230-235`).
- Proposed fix: window the preview table; memoise the derived lists.
- Regression test: preview of 5,000 rows mounts a bounded number of `<tr>`.

### LIBA-11 (P2, data loss in browser mode) Past the localStorage quota the import is kept only in memory

- Commit: f621d49. Confidence: high for browser mode. Effort: M.
- Reproduction: import `inputs/big-18000.csv` in the browser build, Confirm, reload.
- Actual: header "18003 items" and "Not saved", banner "Changes are not being saved. Your last saved copy is still in place." with "Try again", which fails again. After reload the library is back to 3 items. The banner does not say the storage is full or suggest a backup export. Console: `QuotaExceededError`.
- Size: 5,000 items take 1.68 to 1.71 million characters. Not measured, estimate only: with Chromium's limit of roughly 5 million characters per origin, the ceiling is near 15,000 items of this shape, lower with notes, URLs or unit serials.
- Not verified: the Electron build saves to a file first (`storage.js:52-68`), so this should not apply there.
- Root cause: `storage.js:72-81`, banner at `BabinRentals-StickerApp.jsx:820-831`.
- Proposed fix: name the cause in the banner, offer "Export backup now", and warn before confirming an import that will not fit.
- Regression test: mock `setItem` to throw `QuotaExceededError`; the banner names storage and offers the export.

### LIBA-12 (P2, data integrity) The app's own CSV export does not survive a re-import

- Commit: f621d49. Confidence: high (logic), Excel behaviour not tested. Effort: S.
- Reproduction: `logic.audit.test.js` section 7: export items named `+1 Diopter 4x5.65` (SKU `+1DIOP`) and `-2 Stop ND` (SKU `-ND6`), parse the CSV, analyse against the same library.
- Actual: the export writes `'+1DIOP`, `'+1 Diopter…`. On re-import the apostrophe is kept, so names show as "Update" and the two SKUs come back as two new items. The file has no byte-order mark (first bytes `53 4b 55`), and it has no Quantity column.
- Expected: export then import is a no-op.
- Not verified: how Excel shows the Devanagari text of a UTF-8 CSV without a BOM.
- Root cause: `csvSafety.js:4-9`, `exportUtils.js:5-17` and `60-65`; the importer does not undo the prefix.
- Proposed fix: strip one leading apostrophe before `= + - @` on import; write a BOM; add Quantity.
- Regression test: `buildInventoryCsv` then `analyzeImport` gives zero new and zero updated rows.

### LIBA-13 (P2, wrong data) Category guessing puts stands, sandbags and tripods under Lens and monitors under Wireless

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: paste rows with no Category column: `C-Stand 40in`, `Sandbag 15lb`, `SmallHD 702 Monitor`, `Second Hand Tripod`, `Zorblax Widget` (`ui-misc.cjs`).
- Actual: Lens, Lens, Wireless, Lens, Other. An unknown word gets "Other". The category drives the suggested sticker size.
- Root cause: `src/config/tokens.ts:723` matches the bare letters `nd` (inside "stand", "sandbag", "hand") before the Grip rule at 725; `tokens.ts:719` maps `monitor` to Wireless, so line 729 is never reached.
- Proposed fix: word boundaries (`\bnd\b`), fix the monitor branch, and show guessed categories as guesses in the preview.
- Regression test: table test of names to categories.

### LIBA-14 (P2, feedback) Rejected product URLs vanish without a word

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: import `inputs/10-urls.csv`.
- Actual: `http://`, `javascript:`, plain text and credential URLs are saved as empty. Blocking them is right. The preview shows "Will add to library" for each and the toast reports plain success. A 4,021-character `https://` URL is accepted with no length check; whether a label can carry it was not tested.
- Root cause: `ImportView.jsx:351-354`.
- Proposed fix: validate in the preview and add a per-row note "QR URL ignored: must be https".
- Regression test: preview row with an `http://` URL carries a warning note.

### LIBA-15 (P3, polish) Auto-mapping misses common headers, and Category is marked Required when it is not

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: `inputs/21-alt-headers.csv` (`Product Name, Code, Type, Qty, Serial, Link`): only Link is mapped. `inputs/23-reimport-samples.csv`: Category shows a red "Required" chip, yet the import proceeds.
- Root cause: `importUtils.js:98-121`; `APP_FIELDS` line 8 (`required: true`) against the gate at `ImportView.jsx:251`.
- Proposed fix: add synonyms; mark Category optional. Test: `autoMapHeaders` table test.

### LIBA-16 (P3, validation) Import accepts a 125-character SKU and a 600-character name

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: `inputs/25-long-values.csv`; `ui-library.cjs` step H. The edit dialog caps a SKU at 60 characters (`itemUnits.js:144`).
- Proposed fix: apply the same limits in `analyzeImport`. Test: a 61-character SKU row is invalid.

### LIBA-17 (P3, usability) Delete cannot be undone; selection is lost on page change

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: `ui-library.cjs` step B. The dialog says "This cannot be undone." and the toast says "Deleted 1 items" with no Undo. A selection made in the Library is gone after visiting Import and coming back, and after a reload. Search and filter state do come back.
- Proposed fix: Undo on the toast (the toast helper already supports an action, `BabinRentals-StickerApp.jsx:121-133`); fix the plural. Test: delete, click Undo, item is back in place.

### LIBA-18 (P3, feedback) Workbook edge cases

- Commit: f621d49. Confidence: high. Effort: S.
- `inputs/33-fake.xlsx` (plain text): "Excel sheet contains no data rows." instead of "not an Excel file".
- `inputs/30-inventory.xlsx` has a second sheet with data; only the first is read and nothing says so.
- Root cause: `importRows.js:28-36`. Proposed fix: name the sheet that was read and how many others were skipped.

### LIBA-19 (P3, integrity) Backup merge replaces the local QR token and blanks local notes

- Commit: f621d49. Confidence: high (logic only, not run through the UI). Effort: S.
- Reproduction: `logic-results.json` `backupMerge`: local item with `qrToken` `7Kp4mN9xQ2aB` and notes `local`, backup item with another token and empty notes; the merged item has the backup's token and empty notes.
- The Settings text does say merge "takes the backup's values", so this is disclosed. The code comment at `backupUtils.js:277` says identity is kept, and the token is part of identity.
- Proposed fix: keep the local `qrToken`; do not let an empty backup field overwrite a filled one. Test: `mergeBackupData` keeps the local token.

### LIBA-20 (P3, robustness) Two stored items with the same id act as one row

- Commit: f621d49. Confidence: high. Effort: S.
- Reproduction: seed two items with `id: "same"` (`ui-library.cjs` step G): ticking one shows "2 selected", so a delete would remove both. `validateBackupPayload` accepts duplicate ids (`logic-results.json` `backupValidate.dupIds`).
- Root cause: `LibraryView.jsx:106` (`keyOf = id || sku`). Needs a hand-edited backup to occur.
- Proposed fix: reject or re-key duplicate ids on load and on restore.

### LIBA-21 (P3, design note) SKUs that differ only in case are one item

- `inputs/02-sku-case.csv`: `MIC-ntg5`, `mic-NTG5`, `MIC-NTG5` give one item. This is consistent with the edit dialog and is warned about. A re-import with different casing rewrites the stored SKU (`cam-a7s3` to `CAM-A7S3`, shown in the diff). Recorded so the rule is a decision, not an accident.

### LIBA-22 (IDEA) Search does not look at notes; an import gives QR tokens to the whole library

- `B_search.notes_hand` returns 0 rows. Searching notes would help find an item by a remark about it.
- After importing one unrelated row, the two untouched sample items also had a new `qrToken` (`ui-import-results.json`, `08-dups-in-file.csv`, `samplesAfter`). The import text says "Each imported item receives…". Effect on printed QR content not assessed here.

## 4. Not covered

- Electron desktop build: file storage, its size limits and its failure messages. No desktop run was in scope for this lane; `%APPDATA%` was off limits.
- Saved designs across a re-import (check 32). Not run for lack of time. Whether a SKU case change on import orphans a saved design is untested.
- QR payload content after import (what the code encodes for token, URL and SKU). Left to the QR and print lane.
- Inline table edits (name, category, units), the unit serial editor, custom sizes, QR scan modal.
- Legacy migration (`legacyMigration.js`), Rental OS unit JSON import, label catalogue preview: not exercised.
- Backup: only Replace was run through the UI. Merge was checked in logic only. Restore with 5,000 items and the pre-restore snapshot's storage cost were not run.
- Excel's own behaviour when opening the exported CSV (BOM, leading zeros). No Excel automation was used.
- Phone and tablet layouts of Library and Import.
- `.xls` (old binary format) files.
- The `4294967295` freeze in LIBA-02 was seen once and its cause is a hypothesis.
- Timings were taken while other jobs ran on the machine; no CPU throttling profile was applied.

## Things to know before relying on this

- The `4294967295` freeze in LIBA-02 was seen once (Confirm click timed out after 30 s); its cause is a hypothesis.
- The quota ceiling of "about 15,000 items" is an estimate from the measured 5,000-item size, not a measurement.
- LIBA-19 (backup merge) was checked in logic only, not through the UI.
- Timings were taken while other jobs ran, so they are upper bounds.

## Evidence files on disk (this folder)

- Scripts: `gen-inputs.cjs`, `lib.cjs`, `logic.audit.test.js`, `vitest.config.mjs`, `ui-import.cjs`, `ui-library.cjs`, `ui-crash.cjs`, `ui-misc.cjs`, `xlsx-numeric.cjs`, `perf.cjs`, `perf2.cjs`, `ui-perf-import.cjs`
- Results: `logic-results.json`, `ui-import-results.json`, `ui-import-digest.txt`, `ui-library-results.json`, `ui-library.log`, `ui-crash-results.json`, `ui-misc-results.json`, `xlsx-numeric-results.json`, `perf-results.json`, `perf.log`, `perf2-results.json`, `perf2.log`, `ui-perf-import-results-A.json`, `-B.json`, `-C.json`, `perf-import-A.log`, `export-sample.csv`, `export-ui-download.csv`, `backup-roundtrip.json`
- Inputs: `inputs/01-…27-*.csv`, `30-inventory.xlsx`, `31-empty.xlsx`, `32-not-a-spreadsheet.txt`, `33-fake.xlsx`, `34-numeric-barcodes.xlsx`, `big-100.csv`, `big-1000.csv`, `big-5000.csv`, `big-18000.csv`
- Screenshots: `shots/` (import steps per input, library steps, crash, quota, misc)
