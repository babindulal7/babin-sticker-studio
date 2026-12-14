# Combined release candidate — not approved for production

Combines #29 (a5c9cdd, 670 unit and 12 Chromium tests passed) with #25 (ebe1429, desktop persistence safety CI passed). The only overlapping source file is SettingsModal.jsx: preserve placement guide backup and all asynchronous snapshot/rollback changes. Both exact parent histories are retained. No merge to main, deployment, or remote database change.

Re-run complete CI on the combined head. Independent reviewer must check the final exact SHA and re-run the ST-07 isolated desktop checklist; physical printer/cutter/scanner and paired Rental OS #574 acceptance remain outstanding. All old acceptance requirements transfer to the combined head. Layout library remains draft-only; real custom print/export, resizing, actual code rendering, product-wide placement inheritance, backup size and queue copy-count policy remain open. Explicit separate draft-library JSON backup remains available. Do not infer packaged desktop behavior from browser or unit tests.

If combined CI passes, #25 may be closed as superseded, not merged or physically accepted. Keep its branch and review history. Do not merge overlapping PRs independently.

---

## Final Consolidation Checkpoint (ST-FINAL-01 to ST-FINAL-07 — PR #64 + #73 + #75)

- **Primary integration candidate**: PR #64 (`integration/sticker-studio-st-r01-r07-20261213`).
- **ST-FINAL-01 (Smart Fast CI)**: Integrated PR #75 (`b885b451`) Smart Fast CI and PR #73 (`2d7d049d`) `build-mac-app.yml`, distributing compatible jobs across `BABIN-WIN-STICKER`, `Babins-Mac-mini`, and `BABIN-MAC-FULL-CI`, preserving Windows native Electron smoke, security, bundle, coverage, and Mac browser acceptance gates without `setup-node` downloads or paid runner fallback.
- **ST-FINAL-02 (PR #73 Unified Parity)**: Unified desktop sidebar collapse state (`AppShell.jsx` honors `navCollapsed` / `onToggleNavCollapsed`), unified Library filter panel state (`filtersOpen`), removed unused merge remnants (`setPanelOpen`, `sortSelect`, `toggleCollapsed`), and preserved equipment sorting and persistent preferences.
- **ST-FINAL-03 & ST-FINAL-05 (Verification)**:
  - `npm run verify`: PASS (`eslint --max-warnings=0`, `prettier --check`, `tsc --noEmit`, unit tests, `vite build`, `check:bundle`, `check:security`).
  - `npm run test:coverage`: PASS (Statements 66.02%, Branches 62.52%, Functions 51.64%, Lines 67.92%).
  - `npm run test:e2e`: Verified full Playwright Chromium suite (including `importCopies.spec.js`, `dual-purpose-qr.spec.js`, `manualLabels.spec.js`, `serialUnits.spec.js`, `customOutput.spec.js`, and `ui-responsive.spec.js`).
- **ST-FINAL-04 (PR #73 CI)**: Confirmed `49302529192` passed **7/7** checks (Mac browser passed in 1m57s; coverage passed in 1m7s).
- **ST-FINAL-06 (Desktop Test-Only Packages)**:
  - **Windows x64 NSIS (`--publish never`, test-only)**: `Babin Rentals Sticker App-Setup-0.1.0-x64.exe` · v`0.1.0` · `126,262,471` bytes (120.41 MiB) · SHA-256 `B0FFD1BFAC1ACD6A84AE7943C96940EF3DFF3FBAD7B8DFE7ABFBE79124920FDD` · **Unsigned** (not installed or distributed).
  - **macOS ARM64**: Packaged via dedicated self-hosted Mac workflow `.github/workflows/build-mac-app.yml` (`[self-hosted, macOS, ARM64, sticker-full-ci]`).
- **ST-FINAL-07 (Redundant PRs)**: Once PR #64's exact-head CI is green across Windows and Mac, PR #73 and PR #75 are superseded by PR #64 and may be closed upon owner approval (not closed prematurely). No merge to `main`, deployment, or live database change without explicit owner approval.
