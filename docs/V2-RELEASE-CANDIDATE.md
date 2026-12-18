# Babin Sticker Studio V2 — Release Candidate & ST-22–ST-32 Audit Report

**Repository:** `babindulal7/babin-sticker-studio`  
**Baseline SHA (`origin/main`):** `bc5ccb1` (`docs(tasks): update ALL_REMAINING_TODOS.md with completed session progress`)  
**Branch:** `feat/v2-free-designer-rc`  
**Date:** 2026-12-18  
**Release Status:** **Release Candidate Ready for Native Mac/Windows & Physical Print Acceptance (NOT yet publicly released)**

---

## 1. Stage Completion Matrix (ST-22 through ST-32)

| Stage     | Scope                                                                                                                                                                                                                                                                                      | Status                         | Verification Evidence                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| **ST-22** | Free Designer foundation, 40×40 mm default, versioned schema, separate workspace, IA (`My Designs` in mode bar), bottom status bar                                                                                                                                                         | **Verified locally**           | Unit tests (`tests/v2-free-designer.test.jsx`), live Chromium offline render (`1440×900`, `0` errors)                                  |
| **ST-23** | Pro canvas interactions: single/multi-select, marquee box, drag/resize/rotate, flip H/V, aspect lock, neighbor snap guides + `Alt` override, `Space+drag` pan, wheel zoom, `Shift+1` fit, `pointercancel`/`lostpointercapture` safety                                                      | **Verified locally**           | Unit tests for snap guides, Alt override, flip, marquee rect, coalesced undo; live Chromium verification (`deltaW: 0, deltaH: 0`)      |
| **ST-24** | Unlimited layers (text, shapes, pen vector path, image, logo, 11 official category icons, QR, barcode, variable, nested groups), layer ops, clipboard, contextual inspector                                                                                                                | **Verified locally**           | Unit tests + live Chromium Canvas & Pen tool verification                                                                              |
| **ST-25** | My Designs with thumbnails, search, sort (`Recent`/`Name`/`Size`), favourites, archive/restore, duplicate, delete confirm, atomic autosave, crash recovery, `beforeunload` guard, `.babinsticker.json` export/import                                                                       | **Verified locally**           | Unit tests + live Chromium `My Designs` mode bar switch                                                                                |
| **ST-26** | Brand Kit (official White/Dark logos, 11 monochrome category icons from `TypeBadge.jsx`, brand color swatches, approved offline fonts, local asset library with search, dedup, SVG sanitization, drag-drop upload)                                                                         | **Verified locally**           | Live Chromium Brand Kit screenshot + SVG XSS sanitization unit tests                                                                   |
| **ST-27** | Single canonical physical-mm SVG artwork model, Print Queue immutable snapshot integration (`free-<w10>x<h10>`), A4 sheet packing, explicit DPI PNG (`150`/`300`/`600`), offline physical-mm PDF 1.4 (`MediaBox`/`TrimBox`), Thermal 1-bit preview, non-blocking preflight warnings        | **Verified locally**           | Unit tests verifying exact `40 mm = 113.386 pt` PDF MediaBox + live Chromium A4 Print Queue render (`freeInPrintCount: 2`)             |
| **ST-28** | Smart variables (`{{name}}`, `{{sku}}`, `{{serial}}`, `{{category}}`, `{{url}}`), non-mutating **Bind from Library Equipment** with per-unit serial edits & copies, CSV merge (`dynamicTyping: false`, Nepali Unicode, leading zeros), 200-row sequence generator, batch text/logo replace | **Verified locally**           | Unit tests (`equipmentItemsToBatchRows`, `resolveDesignVariables` with `bindCategory`, `replaceTextAndLogosBatch`)                     |
| **ST-29** | Skin Bros token compliance, keyboard shortcuts (`V`/`T`/`R`/`O`/`P`, `Space+drag`, `Ctrl/Cmd+S/P/Z/Shift+Z/D/G/Shift+G`, `Arrow`/`Shift+Arrow`, `Shift+1`) guarded against editable targets, responsive `0 px` overflow across 5 viewports                                                 | **Verified locally**           | `tests/cssTokenUsage.test.js` (3/3), `0 px` overflow at `1024×768`, `1280×800`, `1440×900`, `1920×1080`, `390×844`                     |
| **ST-30** | Independent live bug & performance audit (before/after)                                                                                                                                                                                                                                    | **Verified locally**           | 3 real defects found & fixed (see §2); `tFreeOpenMs` improved `1241 ms → 390 ms`                                                       |
| **ST-31** | Native Mac ARM64 (`BABIN-MAC-FULL-CI`) & Windows x64 (`BABIN-WIN-STICKER`) packaged app launch, upgrade, and physical print acceptance                                                                                                                                                     | **Blocked (hardware/runners)** | Linux sandbox has no macOS/Windows host, no X11 display for Electron (`NO_XVFB`), and no physical A4/thermal printer                   |
| **ST-32** | Release Candidate package, audit report, migration notes, owner approval gate                                                                                                                                                                                                              | **Ready for owner review**     | Full patch delivered against `bc5ccb1`; awaiting native runner build, physical print measurement (`±0.5 mm`), and owner merge approval |

---

## 2. Independent Runtime Bug Log (ST-30)

| ID         | Severity | Area                 | Reproduction & Actual vs. Expected                                                                                                                                                                                                                                                              | Fix & Regression Coverage                                                                                                                                                                                                                       |
| ---------- | -------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BUG-01** | **P1**   | Canvas / Visual      | Opening Free Designer at `1440×900` showed mm ruler tick labels stacked horizontally (`0510152025303540`) and the canonical `<svg width="40mm" height="40mm">` rendered at CSS 96-DPI size (`151 px`) instead of filling the `260×260 px` artboard, misaligning selection handles from artwork. | Added absolute positioning rules for `.fd-ruler-*` and `.fd-artboard-svg > svg { width: 100%; height: 100%; display: block; }` in `src/config/css/designer.js`. Re-verified in live Chromium: `artW: 260, overlayW: 260, deltaW: 0, deltaH: 0`. |
| **BUG-02** | **P2**   | Keyboard / Shortcuts | Arrow-key nudging used `Shift+Arrow = 0.2 mm` and `Arrow = 1 mm`, inverted from ST-29 §12 (`Arrow = small step`, `Shift+Arrow = larger step`).                                                                                                                                                  | Updated to `Arrow = 0.5 mm`, `Shift+Arrow = 2 mm` and added `V`/`T`/`R`/`O`/`P`, `Ctrl/Cmd+S`, `Ctrl/Cmd+P`, `Ctrl/Cmd+G`, `Ctrl/Cmd+Shift+G`, and `Shift+1` (fit canvas).                                                                      |
| **BUG-03** | **P2**   | Styling / Tokens     | New Free Designer utility classes initially referenced undeclared CSS variables (`--ink`, `--ink-2`, `--surface-sunk`, `--accent-soft`), failing `tests/cssTokenUsage.test.js`.                                                                                                                 | Mapped all styles strictly to declared Skin Bros tokens (`--text`, `--text-2`, `--surface-2`, `--accent`). `tests/cssTokenUsage.test.js` passes 3/3.                                                                                            |

---

## 3. Automated Verification & Performance Measurements

- **Lint (`npm run lint:ci`):** Passed (`0` errors, `0` warnings)
- **Format (`npm run format:check`):** Passed
- **Typecheck (`npm run typecheck`):** Passed
- **Unit & Integration Tests (`npm test`):** **193/193 test files, 2,608/2,608 tests passed** (includes `tests/v2-free-designer.test.jsx` 8/8 and `tests/cssTokenUsage.test.js` 3/3)
- **Production Build (`npm run build`):** Passed (`FreeDesignerWorkspace` lazy chunk `69.8 kB` / `20.08 kB` gzip; `index` `1,226.2 kB`; total `2,068.4 kB`)
- **Bundle Budget (`npm run check:bundle`):** Passed (all chunks under `1,500 kB`)
- **Electron Security (`npm run check:security`):** Passed
- **Electron Close-Save (`npm run check:electron-close-save`):** Blocked in headless Linux VM (`Missing X server or $DISPLAY`, no `xvfb-run`); run on Mac/Windows runner during ST-31.
- **Measured Runtime Metrics (Offline Chromium `offline: true`, `dist/index.html`):**
  - Initial app load: `793 ms` (before) → `852 ms` (after)
  - Free Designer open: `1,241 ms` (before) → `390 ms` (after)
  - Horizontal overflow across `1024×768`, `1280×800`, `1440×900`, `1920×1080`, `390×844`: `0 px`
  - Console/Page errors: `0`

---

## 4. Migration Notes & Known Limitations

- **Zero Breaking Data Changes:** Free Designer stores projects, assets, templates, and recovery drafts under isolated storage keys (`babin_v2_free_designs`, `babin_v2_free_assets`, `babin_v2_free_templates`, `babin_v2_free_recovery`). Existing Library items, Equipment drafts, Category looks, Print History, and Settings are untouched.
- **Unknown Future Schema Guard:** Documents with `schemaVersion > 1` open safely in read-only mode without mutating saved data.
- **Remaining Owner / Hardware Gates (ST-31 & ST-32):**
  1. Run `npm run desktop:mac` on `BABIN-MAC-FULL-CI` and `npm run desktop:win` on `BABIN-WIN-STICKER`, verifying fresh install, upgrade persistence, Retina/Windows DPI scaling, and `npm run check:electron-close-save`.
  2. Perform physical A4 and thermal roll test prints of `40 × 40 mm` and mixed-size Free Designs, measuring physical dimensions (`±0.5 mm` tolerance) and verifying phone + USB QR/barcode scans.
  3. Owner review and approval before merging to `main` and publishing a signed desktop release.
