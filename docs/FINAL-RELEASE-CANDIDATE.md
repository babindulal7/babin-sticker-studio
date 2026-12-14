# Combined release candidate — not approved for production

Combines #29 (a5c9cdd, 670 unit and 12 Chromium tests passed) with #25 (ebe1429, desktop persistence safety CI passed). The only overlapping source file is SettingsModal.jsx: preserve placement guide backup and all asynchronous snapshot/rollback changes. Both exact parent histories are retained. No merge to main, deployment, or remote database change.

Re-run complete CI on the combined head. Independent reviewer must check the final exact SHA and re-run the ST-07 isolated desktop checklist; physical printer/cutter/scanner and paired Rental OS #574 acceptance remain outstanding. All old acceptance requirements transfer to the combined head. Layout library remains draft-only; real custom print/export, resizing, actual code rendering, product-wide placement inheritance, backup size and queue copy-count policy remain open. Explicit separate draft-library JSON backup remains available. Do not infer packaged desktop behavior from browser or unit tests.

If combined CI passes, #25 may be closed as superseded, not merged or physically accepted. Keep its branch and review history. Do not merge overlapping PRs independently.

---

## Final Consolidation Checkpoint (ST-FINAL-01 to ST-FINAL-07 & RG-01 to RG-07 — PR #64 + #73 + #75)

- **Primary integration candidate**: PR #64 (`integration/sticker-studio-st-r01-r07-20261213`).
- **RG-01 (Mac CI Optimization)**: Removed `actions/setup-node@v7` from `mac-full-ci` (`Full CI (dedicated macOS ARM64)`) and `build-mac-app.yml`; both now reuse the verified local Node 22 ARM64 tool-cache (`Select cached Node.js (macOS/Linux)`), verifying Node version, `arm64` architecture, and `BABIN-MAC-FULL-CI` runner identity with zero paid runner fallback.
- **RG-02 (Skin Screenshot Evidence Restored)**: Updated `scripts/capture-skin-evidence.mjs` to capture `[375, 820, 1280, 1440]` px across light/dark themes, including desktop sidebar expanded/collapsed, Library filters expanded/collapsed, Library, Designer, Print Queue, Production, Import, Job history, Verify, and Settings. Local run verified **140/140** screenshots with **0 overflows** (`baselineSha: 9342c331`, `candidateSha: c2723e11`). CI `browser-acceptance` uploads the `skin-evidence` artifact with baseline and candidate SHAs.
- **RG-03 & RG-05 (Verification & Parity)**:
  - `npm run verify`: PASS (`eslint --max-warnings=0`, `prettier --check`, `tsc --noEmit`, 124 test files / 1,449 unit tests, `vite build`, `check:bundle` 1261.3 kB / 1500 kB, `check:security`).
  - `npm run test:coverage`: PASS (Statements 66.02%, Branches 62.52%, Functions 51.64%, Lines 67.92%).
  - `npm run test:e2e`: Verified full Playwright Chromium suite (including `importCopies.spec.js`, `dual-purpose-qr.spec.js`, `manualLabels.spec.js`, `serialUnits.spec.js`, `customOutput.spec.js`, and `ui-responsive.spec.js`).
  - Feature parity confirmed across PR #64, #73, and #75: equipment name/SKU editing, serials/quantities, multiple sizes/shapes, custom sizes & print-validation restrictions, rack/shelf/case labels, dual-purpose QR identity + legacy SKU scanning, warning-only duplicate printing, backup/restore safety, unified sidebar & Library preferences, responsive Skin UI, and print geometry/calibration.
- **RG-04 (Desktop Test-Only Packages)**:
  - **Windows x64 NSIS (`--publish never`, test-only)**: `Babin Rentals Sticker App-Setup-0.1.0-x64.exe` · v`0.1.0` · `126,262,471` bytes (120.41 MiB) · SHA-256 `B0FFD1BFAC1ACD6A84AE7943C96940EF3DFF3FBAD7B8DFE7ABFBE79124920FDD` · **Unsigned** (not installed or distributed).
  - **macOS ARM64**: Packaged via `.github/workflows/build-mac-app.yml` on `BABIN-MAC-FULL-CI` with `SHA256SUMS.txt`, `codesign --verify --deep --strict`, and isolated Electron smoke test (`scripts/smoke-electron.mjs`).
- **RG-06 (Physical Acceptance)**: Owner-operated synthetic checklist created at [PHYSICAL-ACCEPTANCE-CHECKLIST.md](PHYSICAL-ACCEPTANCE-CHECKLIST.md). Production dual-purpose QR links remain disabled/warned until public resolver, inventory identity, and physical scanning are verified.
- **RG-07 (Superseded PRs)**: PR #73 (`2d7d049d`, 7/7 CI passed) and PR #75 (`b885b451`, 7/7 CI passed) are fully superseded by PR #64. Do not close PR #73 or PR #75 or merge PR #64 to `main` until exact-head CI across all 8 jobs is green and owner approves.
