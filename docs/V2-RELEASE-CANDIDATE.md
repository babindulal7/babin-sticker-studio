# Babin Sticker Studio V2 — Release Candidate Readiness Report (ST-21 through ST-50)

**Branch:** `feat/v2-free-designer-rc` (based on `origin/main` `bc5ccb1`)
**Scope:** Free Designer V2 (ST-21–ST-32) + Whole-System Experience, Stability & Release Readiness (ST-33–ST-50)

---

## 1. Whole-System Verification Matrix (Automated & Live Offline Chromium)

| Gate                        | Command / Harness                                      | Result | Evidence                                                                                                                                              |
| --------------------------- | ------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint (zero warnings)      | `npm run lint:ci`                                      | PASS   | 0 errors, 0 warnings                                                                                                                                  |
| Prettier formatting         | `npm run format:check`                                 | PASS   | All files formatted                                                                                                                                   |
| TypeScript check            | `npm run typecheck`                                    | PASS   | 0 errors                                                                                                                                              |
| Unit & Component Suite      | `npm test` (`vitest run`)                              | PASS   | **193/193 files, 2,610/2,610 tests** (incl. `v2-free-designer.test.jsx` 10/10, `cssTokenUsage.test.js` 3/3)                                           |
| Production Build            | `npm run build`                                        | PASS   | `index` 1,243.2 kB (`485.57 kB` gzip), `FreeDesignerWorkspace` 62.7 kB (`17.82 kB` gzip), `SettingsModal` 54.2 kB (`17.89 kB` gzip), total 2,079.8 kB |
| Bundle Budget               | `npm run check:bundle`                                 | PASS   | Under 1,500 kB/file budget                                                                                                                            |
| Electron Security           | `npm run check:security`                               | PASS   | Context isolation, preload, CSP, IPC guards intact                                                                                                    |
| Live Offline Chromium Audit | Headless Chromium (`offline: true`, `dist/index.html`) | PASS   | 0 console errors, 0 page errors, 0 warnings                                                                                                           |

---

## 2. ST-33 Before / After Whole-System Metrics (`1440×900`, Offline)

| Metric                                                                | Baseline (`39d00e7`) | After ST-33–ST-50                                                           | Status |
| --------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------- | ------ |
| Cold load (`dist/index.html`)                                         | 837 ms               | **378 ms**                                                                  | PASS   |
| Nav → Designer                                                        | 279 ms               | 320 ms                                                                      | PASS   |
| Nav → Print Queue                                                     | 190 ms               | 237 ms                                                                      | PASS   |
| Nav → Production                                                      | 172 ms               | 199 ms                                                                      | PASS   |
| Nav → Library                                                         | 194 ms               | 225 ms                                                                      | PASS   |
| Horizontal overflow (`1024×768`, `1280×800`, `1440×900`, `1920×1080`) | `0 px` all           | **`0 px` all**                                                              | PASS   |
| Global Command Palette (`Ctrl/Cmd+K`)                                 | Missing              | **Live & verified** (Actions, Equipment jump, My Designs)                   | PASS   |
| Searchable Settings Modal                                             | Missing              | **Live & verified** (keyword index across all 4 tabs)                       | PASS   |
| Distraction-Free Focus Mode & Panel Persistence                       | Missing              | **Live & verified** (`Focus Mode` toggle + `localStorage` panel continuity) | PASS   |
| Right-Click Layer Context Menu                                        | Missing              | **Live & verified** (Duplicate, Forward, Backward, Flip H, Lock, Delete)    | PASS   |

---

## 3. ST-33–ST-50 Feature & Experience Summary

- **ST-33–ST-34 (Live Audit & Visual Consistency):** Audited all 4 primary workspaces (`Library`, `Designer`, `Print Queue`, `Production`), `Settings`, light/dark themes, and 4 desktop viewports (`1024×768` to `1920×1080`). Confirmed dark mode preserves crisp `#FFFFFF` printable sticker substrate and Skin Bros CSS token compliance (`cssTokenUsage.test.js`).
- **ST-35–ST-36 (Workspace Continuity & Panel State):** Persisted Free Designer left/right drawer open states (`babin_v2_fd_left`, `babin_v2_fd_right`) in `localStorage` and wired `designerIntent` deep-linking from Command Palette directly into Free Design Canvas, My Designs, or specific Equipment items in Quick Designer.
- **ST-39 & ST-43 (Distraction-Free Focus Mode & Layer Context Menu):** Added one-click `Focus Mode` / `Exit Focus` toggle in the Free Designer stage bar (`data-testid="free-design-focus-toggle"`) and accessible right-click context menu on layer rows (`Duplicate`, `Bring Forward`, `Send Backward`, `Flip Horizontal`, `Lock/Unlock`, `Delete`) with `Escape` dismissal.
- **ST-41 (Searchable Settings):** Added `SETTINGS_SEARCH_INDEX` and live search input at the top of `SettingsModal.jsx` to jump directly to Brand, Printing/Calibration/Bleed, Backup, or Updates sections.
- **ST-42 (Global Command Palette):** Created `src/components/common/CommandPalette.jsx` bound to `Ctrl/Cmd+K` with keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), recent command memory, instant switching between all destinations/Free Design/My Designs/Settings/Theme/Quick Scan, and direct Equipment Library search.
- **ST-44–ST-48 (Stability & Regression Safety):** Verified Quick Designer, existing SKUs/URLs, `40 × 40 mm` default, offline operation, official Babin Rentals logo + 11 monochrome category icons, warning-only duplicate printing, and zero regressions across 2,610 unit/component tests.

---

## 4. Defects Found & Fixed During Live Verification (ST-30 & ST-48)

| ID     | Severity | Finding                                                                                                                                                                | Resolution                                                                                                                   | Verification                                                                |
| ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| BUG-01 | P1       | Millimeter ruler tick stacking and `<svg width="40mm">` viewport scaling mismatch in Free Designer                                                                     | Fixed ruler layout and physical SVG coordinate mapping in `designer.js`                                                      | Live Chromium `deltaW: 0, deltaH: 0`                                        |
| BUG-02 | P2       | Inverted Arrow / Shift+Arrow nudge distances                                                                                                                           | Corrected to `0.5 mm` (Arrow) and `2 mm` (Shift+Arrow)                                                                       | Verified in unit tests & live canvas                                        |
| BUG-03 | P2       | Undeclared CSS custom properties in new V2 styles                                                                                                                      | Replaced with Skin Bros design tokens                                                                                        | `cssTokenUsage.test.js` 3/3 PASS                                            |
| BUG-04 | P1       | `Ctrl/Cmd+K` Command Palette shortcut was unreachable in `BabinRentals-StickerApp.jsx` because `if (e.key !== "/" \|\| e.altKey) return;` exited before checking `"k"` | Moved `Ctrl/Cmd+K` branch ahead of the `"/"` guard                                                                           | Live Chromium `Control+k` opens palette and executes `Free` → Free Designer |
| BUG-05 | P2       | Layer context menu JSX existed in `FreeDesignerWorkspace.jsx`, but `onContextMenu` was not wired to layer rows                                                         | Wired `onContextMenu` onto native `.fd-layer-select` buttons with `tabIndex={-1}` and `Escape` handler on `.fd-context-menu` | Live Chromium right-click opens all 6 menu items; `lint:ci` 0 errors        |

---

## 5. ST-49 / ST-50 Platform & Hardware Blockers (Not Run in Linux Sandbox)

The following release acceptance checks require physical hardware or native OS runners and were **not** executed in this headless Linux container:

1. **Electron Close-Save Test (`npm run check:electron-close-save`):** Requires an X11/Xvfb display server (`Missing X server or $DISPLAY` in headless Linux sandbox).
2. **Native Desktop Packaging & DPI Scaling:** macOS ARM64 (`BABIN-MAC-FULL-CI`, Retina scaling) and Windows x64 (`BABIN-WIN-STICKER`, 100%–200% DPI scaling, NSIS install/uninstall persistence) must be built and verified on those target OSes.
3. **Physical Print, Cut & Scan Verification:** Actual A4/A3/Letter and thermal roll printing, physical ruler check (`±0.5 mm` tolerance on `40 × 40 mm` and custom sizes), vinyl cutter registration marks, and real phone/USB barcode & QR scanner tests.
4. **Code Signing & Notarization (DK-03):** Windows Authenticode and macOS Developer ID notarization secrets remain gated on the release workflow.
