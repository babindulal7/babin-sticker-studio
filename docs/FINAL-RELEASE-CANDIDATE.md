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
  - `npm run verify`: PASS (`eslint --max-warnings=0`, `prettier --check`, `tsc --noEmit`, 124 test files / 1,449 unit tests, `vite build`, `check:bundle`, `check:security`).
  - `npm run test:coverage`: PASS (Statements 66.06%, Branches 62.55%, Functions 51.92%, Lines 67.97%).
  - `npm run test:e2e`: Verified `tests-e2e/ui-library.spec.js` and `tests-e2e/ui-shell.spec.js` (73/73 passed locally after final `LibraryView.jsx` accessible-description & phone folded-filter fix) plus full Chromium suite (`importCopies.spec.js`, `dual-purpose-qr.spec.js`, `manualLabels.spec.js`, `serialUnits.spec.js`, `customOutput.spec.js`, and `ui-responsive.spec.js`).
  - **Runner status blocker**: Self-hosted macOS runners (`BABIN-MAC-FULL-CI` and `Babins-Mac-mini`) were `offline` in GitHub Actions during final CI checks, preventing automated Mac CI (`mac-full-ci`, `mac-browser-acceptance`) and `Build Mac App` execution until brought back online.
  - Feature parity confirmed across PR #64, #73, and #75: equipment name/SKU editing, serials/quantities, multiple sizes/shapes, custom sizes & print-validation restrictions, rack/shelf/case labels, dual-purpose QR identity + legacy SKU scanning, warning-only duplicate printing, backup/restore safety, unified sidebar & Library preferences, responsive Skin UI, and print geometry/calibration.
- **RG-04 (Desktop Test-Only Packages)**:
  - **Windows x64 NSIS (`--publish never`, test-only)**: CI run [`49325780358`](https://github.com/babindulal7/babin-sticker-studio/actions/runs/49325780358) (`babin-rentals-sticker-windows-test-only` on `BABIN-WIN-STICKER`, `250c581`) produced `Babin Rentals Sticker App-Setup-0.1.0-x64.exe` · v`0.1.0` · SHA-256 `857ac6a48854902b4c290f2db512d2cad9a97b52b4858c21814237ae9719c93e` · Signing status: `NotSigned` (`Distribution blocked: valid signature not verified.`). Local build also produced `126,262,471` bytes (`120.41 MiB`, unsigned).
  - **macOS ARM64**: Configured via `.github/workflows/build-mac-app.yml` on `BABIN-MAC-FULL-CI` with `SHA256SUMS.txt`, `codesign --verify --deep --strict`, and isolated Electron smoke test (`scripts/smoke-electron.mjs`); queued/blocked while `BABIN-MAC-FULL-CI` is offline.
- **RG-06 (Physical Acceptance)**: Owner-operated synthetic checklist created at [PHYSICAL-ACCEPTANCE-CHECKLIST.md](PHYSICAL-ACCEPTANCE-CHECKLIST.md). Production dual-purpose QR links remain disabled/warned until public resolver, inventory identity, and physical scanning are verified.
- **RG-07 (Superseded PRs)**: PR #73 (`2d7d049d`, 7/7 CI passed) and PR #75 (`b885b451`, 7/7 CI passed) are fully superseded by PR #64. Do not close PR #73 or PR #75 or merge PR #64 to `main` until exact-head CI across all 8 jobs is green and owner approves.
