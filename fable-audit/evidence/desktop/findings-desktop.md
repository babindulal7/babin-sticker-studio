# Desktop, security and reliability audit: Babin Rentals Sticker Studio

- Date: 2026-12-16. Scope: desktop shell, security, persistence, release readiness, CI, maintainability, privacy.
- Baseline: `main` at `f621d49` (worktree `audit-main-wt`, read-only). Installed-build copy: version 0.1.0, its `electron/*.cjs` are byte-identical to `f621d49` (`diff -rq` printed nothing). PR #92 local worktree `d60d2e2`: `electron/` is also identical to main.
- Platform for every run: Windows 11 Pro 10.0.26300, Electron 45.7.0, isolated profiles under the session scratchpad through the `entry.cjs` harness. The real profile was never opened; only its file names and sizes were listed.
- Nothing was fixed. No installer, uninstaller or installed `.exe` was run. GitHub access was read-only.
- Evidence files in this folder: `01-…log` to `07-…log`, `06-npm-audit-*.json`, scripts in `scripts/`.

Counts: P0 0, P1 3, P2 12, P3 8, IDEA 1 (24 findings).

Note: these DK-* IDs come from this audit run. They do not match the DK-* IDs already used in `fable-audit/FABLE_FINDINGS.md` (for example DKA-03 and DKA-04 there mean different things). They must be reconciled before the register is final.

## 1. Checks table

| # | Check | Result | Evidence |
|---|---|---|---|
| C01 | Main window: contextIsolation on, nodeIntegration off, sandbox on, webSecurity on, no webview | PASS | `04` "effective webPreferences per window"; `electron/ipcGuards.cjs:14-26` |
| C02 | Preload exposes only `storage`, `desktopPrint`, `desktopUpdate` (10 functions), no raw `ipcRenderer` | PASS | `electron/preload.cjs:1-29`; `tests/electronSecurity.test.js` passed |
| C03 | Every IPC handler checks the sender first | PASS | `electron/main.cjs:105,133,138,143,148,167,171,212,286`; print window had no bridge (`04`: `storage=undefined desktopPrint=undefined`) |
| C04 | Storage IPC limits: empty key, 201-char key, non-string value, value over 50 MB | PASS | `03` `[F5]`: all four refused with a message |
| C05 | Storage IPC with prototype key names | FAIL | `03` `[F5]`: `get('constructor')` and `get('toString')` throw "An object could not be cloned"; `get('__proto__')` returns `{}` (DKA-15) |
| C06 | Main window cannot navigate away (`https:`, `file:`, `javascript:`) | PASS | `04` three "navigate main window" lines: URL unchanged |
| C07 | `window.open` of `file:`, `data:`, `mailto:`, `ms-settings:`, UNC, `blob:` is denied | PASS | `04` "window.open results": all `null` |
| C08 | External links limited to safe web links | FAIL (minor) | `04`: `http://example.com/` and `https://user:pw@example.com/` reached `shell.openExternal` (recorder stub, no real browser) (DKA-14) |
| C09 | Content-Security-Policy on the app page | FAIL | No CSP meta in `dist/index.html` on main or in the installed build; no header set in `main.cjs`; `04`: `meta tag: NONE`, `eval allowed: true`; Electron warning printed in `01` (DKA-05) |
| C10 | Hostile item name, SKU, category, brand, phone, QR URL and SVG logo do not execute in app pages | PASS | `04` `[XSS in app pages]`: `xss:0, rawImg:0, injectedScripts:0`, no `javascript:`/`file:` hrefs |
| C11 | Hostile strings are escaped in the print content, and `print:pdf` of that content runs no script | PASS | `04` `[print content]`: raw `<img src=x` false, raw `<script` false, escaped form present; no `XSS-FIRED` console message from any window |
| C12 | Print window is harmless if a script ever reaches it | FAIL | `04` `[print window console]`: script ran from `file:` and read a synthetic file by `fetch`, XHR and iframe (DKA-06) |
| C13 | Print temp file removed after use | PASS | `04`: 0 leftover `babin-print-*` files; stale-file sweep at `main.cjs:330-347` (code read) |
| C14 | Restart keeps items, queue, numbering, settings, theme, designer size | PASS | `01`: all survived |
| C15 | Restart keeps the Designer colour choice on main | FAIL (known) | `01`: `yellowChecked "true" -> "false"` (DKA-10) |
| C16 | Truncated save file: corrupt copy kept, `.bak` used | PASS, but silent | `02` `[F1]`: `app-storage.corrupt-….json` kept, data from `.bak`; no on-screen notice, last save lost (DKA-03) |
| C17 | Save file and `.bak` both corrupt | PASS, but silent | `02` `[F2]`: items came back from the localStorage copy with no notice (DKA-03) |
| C18 | Save file missing, `.bak` present | PASS, but silent | `02` `[F3]` |
| C19 | Valid JSON file with one unparsable value | FAIL | `02` `[F3b]`: whole app blocked by "Your saved data could not be opened", only "Try again" offered (DKA-07) |
| C20 | Read-only save file: failure is shown, old file kept | PASS | `02` `[F4]`: "Not saved" + banner; file unchanged. Raw `EPERM` path shown to the user (DKA-17) |
| C21 | 25 parallel saves all land, no temp files left | PASS | `03` `[F6]` |
| C22 | Change then close the window at once (small store, and 3.9 MB store) | PASS | `03` `[QUIT-RACE …]`: the last change was on disk both times |
| C23 | Second instance exits and the first keeps its window | PASS | `03` `[SECOND INSTANCE]`: exit code 0, 1 window |
| C24 | Save cost with 5,000 items and a 2 MB logo | PASS | `03` `[PERF]`: file 3,863,223 bytes (+ equal `.bak`), single-key save 18-21 ms, launch to Library about 2.0 s |
| C25 | All 19 store keys survive restart and `.bak` recovery at the file layer | PASS | `07`: 19 of 19 both times |
| C26 | Backup: own export validates, restores into an empty store, re-export is equal | PASS (logic level) | `05` round trip `true`. In-memory stores, not the UI |
| C27 | Backup: malformed files refused | PARTIAL | `05`: array, bad items, bad queue, 26 MB, newer job history refused; unknown version `9.0` and wrong-typed fields accepted (DKA-08) |
| C28 | Restore reports a failed save | FAIL | `05`: with every save failing, "stock profiles, printer profiles, cutter profile" are still reported as written (DKA-09) |
| C29 | UI export, then UI restore into a fresh Electron profile | NOT RUN | The export opens a native save dialog that the harness cannot drive |
| C30 | In-app update is off in packaged builds | PASS (code read) | `electron/updateGuards.cjs:8` (`PACKAGED_RELEASE_UPDATES_APPROVED = false`), `electron/updater.cjs:158-161` |
| C31 | Update download, signature check, downgrade block against a real feed | NOT RUN | No feed exists; unit tests only (`tests/releaseManifest.test.js`, `verifiedReleaseDelivery.test.js`, not run here) |
| C32 | Published release exists | FAIL | `gh release list`: none; no tags; `babin-sticker-studio-releases` repository does not resolve |
| C33 | Windows installer install, upgrade, uninstall, rollback | NOT RUN | Forbidden in this audit; no record of it found either (section 4) |
| C34 | Code signing | FAIL (documented) | `docs/WINDOWS-INSTALL.md` "The installer is not code-signed"; no signing secrets in any workflow |
| C35 | `npm audit` | 12 moderate, 0 high, 0 critical | `06-npm-audit-all.json`; production-only: 2 moderate (`06-npm-audit-prod.json`) |
| C36 | Latest CI on main `f621d49` | PASS | Run 49826356958: 7 jobs passed, "Full CI (dedicated macOS ARM64)" skipped |
| C37 | CI on PR #92 | PASS | 7 checks passed, 1 skipped; GitHub head is `3157a7d`, not the local `d60d2e2` |
| C38 | Merge gate enforced by GitHub | BLOCKED | Branch protection and rulesets API return 403 "Upgrade to GitHub Pro or make this repository public" (DKA-01) |
| C39 | Unit tests for file store, IPC guards, security rules, backup, persistence safety, legacy migration | PASS | 6 files, 65 tests passed on `f621d49` |
| C40 | Runtime outbound requests | PASS (code read) | No `fetch`, `XMLHttpRequest`, `net.request`, `sendBeacon` or `WebSocket` in `src/`, the root component or `electron/`; `net` is used only for `net.isOnline()` |
| C41 | macOS build, Gatekeeper, notarization | NOT RUN | Windows machine only |
| C42 | Physical print | NOT RUN | No printer used |

## 2. Persistence matrix (main `f621d49`, isolated Electron)

"Restart" is change, quit, relaunch. "Corrupt-file recovery" is a truncated `app-storage.json` with a good `.bak`.

| Data | Where it is kept | Survives restart | Survives corrupt-file recovery |
|---|---|---|---|
| Items | `babin_sticker_items` in save file + localStorage | Yes, observed (`01`, `02`) | Yes, observed (`02` F1). The save made last before the damage is lost |
| Print queue and quantities | `babin_sticker_queue` | Yes, observed (`01`) | Yes at file layer (`07`); UI not run |
| Numbering (start, padding) | inside the queue entry | Yes, observed (`01`) | Same as queue |
| Settings (phone, cut marks) | `babin_sticker_settings` | Yes, observed (`01`) | Yes at file layer (`07`) |
| Theme | `babin_sticker_theme` | Yes, observed (`01`) | Yes at file layer (`07`) |
| Designer size (template) | `babin_sticker_designer_template` | Yes, observed (`01`) | Yes at file layer (`07`) |
| Designer design (colour and other choices held in `DesignerView` state) | not saved unless stored as a product design | No, observed (`01`) | Not applicable |
| Product designs | `babin_product_designs_v1` | Key written and reloaded (`01`); a real design through the UI was not run | Yes at file layer (`07`) |
| Job history | `babin_job_history` | File layer yes (`07`); UI not run | File layer yes (`07`) |
| Saved label styles | `babin_style_templates_v1` | File layer yes; UI not run | File layer yes |
| Printer and cutter calibration | `babin_sticker_printer_calibration`, `…_cutter_calibration` | File layer yes; UI not run | File layer yes |
| Media (stock) profiles | `babin_sticker_media_profiles` | File layer yes; UI not run | File layer yes |
| Placement guides | `babin_placement_guides` | File layer yes; UI not run | File layer yes |
| Layout drafts | `babin_layout_drafts` | File layer yes; UI not run | File layer yes |
| Saved manual labels | `babin_manual_labels` | File layer yes; UI not run | File layer yes |
| Saved sheets for reuse | `babin_sticker_saved_sheets` (not in `STORE_KEYS`, not in backups) | File layer yes; UI not run | File layer yes |
| Sidebar collapse, row density, table layout, library layout, sheet orientation | localStorage only | Not run | Not in the save file, so not covered by `.bak` |
| Update preferences | `update-preferences.json` | Not run | Separate file, no `.bak` |

"File layer yes" means a synthetic value written through `window.storage.set` came back after quit and relaunch, and again after truncation (`07`). It does not prove the screen that owns the key writes it on every change.

## 3. Findings

### DKA-01 (P1, release) No GitHub-enforced merge gate could be confirmed
- Platform / build: GitHub repository, private, checked 2026-12-16.
- Reproduce: `gh api repos/babindulal7/babin-sticker-studio/branches/main/protection` and `…/rulesets`.
- Expected: required checks and review are enforced on `main`.
- Actual: both calls return 403 "Upgrade to GitHub Pro or make this repository public to enable this feature". `ci.yml:271` keeps a "legacy check name retained for branch protection", yet PR #92 shows `reviewDecision` empty and `mergeStateStatus: CLEAN`.
- Impact: CI results are advice. A red or unreviewed change can be merged; main had failed runs on 9342c33, 4ba60ae and 8f37841.
- Root cause: plan limitation (hypothesis: the feature is unavailable rather than hidden from this token).
- Proposed fix: owner decision: paid plan, or a documented manual rule (merge only when all checks are green, recorded in the PR).
- Regression test: a scheduled read-only job that fails when main's head commit has a non-success check.
- Effort S. Confidence medium.

### DKA-02 (P1, release) No release evidence exists for the build that is installed
- Build: installed 0.1.0 (WIN01, 15 Dec 2026), main `f621d49`.
- Observed: no GitHub release, no tag; `release-desktop.yml` has never run; "Build Windows App" last ran on `fa275c7` (a branch tip), not on `f621d49`; installer is unsigned (`docs/WINDOWS-INSTALL.md`); issue #36 "Release gate" is open with every box unchecked, last updated 2026-12-12; its body states "No Mac/Windows packaging run found for this head" and "No independent review submitted".
- Expected: a release ties a version to a commit, a checksum, a signer and a signed-off checklist.
- Actual: version 0.1.0 is not tied to any commit on GitHub; the five-item Windows checklist in `docs/WINDOWS-INSTALL.md` is unticked.
- Impact: nobody can say which source produced the installed app; a bad build cannot be traced or reproduced.
- Root cause: release process defined in documents and workflows, not yet executed.
- Proposed fix: run the candidate workflow on main, record SHA-256, commit and checklist result in issue #36, tag the commit.
- Regression test: the candidate workflow fails when the `package.json` version already has a tag on another commit.
- Effort M. Confidence high.

### DKA-03 (P1, reliability) Recovery from a damaged save file is silent, and can roll data back
- Build: main `f621d49`, Windows, isolated Electron.
- Reproduce: `scripts/t-failure.cjs` F1 and F2. F1: truncate `app-storage.json`, start the app. F2: damage the file and the `.bak`, start the app.
- Expected: the operator is told the file was damaged, which copy is in use, and that recent changes may be missing.
- Actual: F1: header shows "Saved 10:43 PM", no alert; the marker reads `"second-last"`, not `"last"`. F2: no alert; items came from the browser localStorage copy, the marker is gone. The only trace is a `console.warn` in the main process, which is not written to any file.
- Impact: the last printed-status or numbering change can vanish with no sign. In the F2 case the app shows whatever localStorage last held, which may be older than the file.
- Root cause: `electron/fileStore.cjs:117-135` logs and continues; `electron/main.cjs:104-117` returns only the value; `src/utils/storage.js:125-154` falls back to localStorage when the desktop value is null.
- Proposed fix: return a recovery flag from `storage:get` (or a `storage:status` call) and show a banner naming the corrupt file kept; write main-process warnings to a log file in the data folder.
- Regression test: Electron test that truncates the file and asserts a visible recovery notice.
- Effort M. Confidence high.

### DKA-04 (P2, release/docs) Documents and code name the wrong data folder
- Reproduce: read `docs/WINDOWS-INSTALL.md` ("`%APPDATA%\Babin Rentals Sticker App\`") and the comment at `electron/main.cjs:25-26`; list `%APPDATA%`.
- Actual: the real folder is `%APPDATA%\babin-rentals-sticker-app` (package `name`; the packaged `package.json` has no `productName`). No "Babin Rentals Sticker App" folder exists.
- Impact: recovery steps send the owner to a folder that is not there. If a top-level `productName` is added later, Electron would use a new folder and the app would open empty after an upgrade (hypothesis, not run).
- Proposed fix: correct the documents and pin the folder with an explicit `app.setName` or `app.setPath("userData", …)`.
- Regression test: unit test that the packaged name resolves to `babin-rentals-sticker-app`.
- Effort S. Confidence high (mismatch), medium (upgrade risk).

### DKA-05 (P2, security) No Content-Security-Policy
- Build: main `f621d49` and installed 0.1.0.
- Reproduce: open either `dist/index.html`; run `scripts/t-security.cjs`.
- Actual: no CSP meta or header; `eval` works; Electron prints its "Insecure Content-Security-Policy" warning. `scripts/lib/electronSecurityRules.mjs` has no CSP rule, so `npm run check:security` passes.
- Impact: no second barrier if an injection is ever introduced. The renderer holds the storage and print bridge.
- Proposed fix: a meta CSP in `index.html` (`default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'none'`), plus a rule in the security check.
- Regression test: security check fails when the built `index.html` has no CSP; Electron smoke asserts `eval` is blocked.
- Effort S to M (inline `<style>` use needs checking). Confidence high.

### DKA-06 (P2, security) Print windows run scripts and can read local files
- Reproduce: `scripts/t-security.cjs`, "print window with a script": `desktopPrint.printPdf` with an HTML document containing a script.
- Expected: a print document is inert.
- Actual: the script ran at `file:` origin and read a synthetic file by `fetch`, XHR and iframe. The window has no bridge and no opener. Nothing in the code stops it making network requests (not run; no live network allowed).
- Impact: none today, because item text is escaped (C10, C11). If an injection into `contentHtml` ever appears, it can read files the Windows user can read.
- Root cause: `electron/ipcGuards.cjs:22-26` (no script restriction); `electron/main.cjs:240-241` loads the HTML from a `file:` temp path.
- Proposed fix: add `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">` to the document in `main.cjs` before writing it, or serve it from a private protocol.
- Regression test: `print:pdf` with a script asserts no console output from the print window.
- Effort S. Confidence high.

### DKA-07 (P2, reliability) One unreadable value blocks the whole app, with a misleading message
- Reproduce: `scripts/t-failure.cjs` F3b: save file is valid JSON but `babin_sticker_queue` holds text that is not JSON.
- Actual: full-screen "Your saved data could not be opened … Close any other program that may be using the file, then try again." with only "Try again" offered. Items and settings were readable but are not shown; no export or reset is offered.
- Expected: say which part is damaged, keep the readable parts usable, or offer "export what can be read" and "start that part empty".
- Root cause: `BabinRentals-StickerApp.jsx:176-180`.
- Regression test: component test with one bad key asserts the message names the part and offers a way forward.
- Effort M. Confidence high.

### DKA-08 (P2, reliability) Backups and the save file have no enforced version
- Reproduce: `scripts/t-backup.mjs`.
- Actual: a backup with `version: "9.0"` and an unknown section is valid; wrong-typed item and settings fields (`customLogo` as an object, `qrBaseUrl: "javascript:alert(1)"`, `category: 42`) are valid. `app-storage.json` has no version at all; only job history and manual labels check theirs.
- Impact: rolling back to an older build over newer data, or restoring a newer backup into an older build, is not detected. Wrong-typed fields go straight into state (`setSettings(backup.settings)` in the root component's `onRestoreBackup`).
- Proposed fix: write `schemaVersion` in the save file and backup; refuse a higher major; type-check known fields.
- Regression test: validate refuses version 9.0 and a wrong-typed `customLogo`.
- Effort M. Confidence high.

### DKA-09 (P2, bug) Restore says profiles were written when the save failed
- Reproduce: `scripts/t-backup.mjs` last line: every save returns `{ok:false}`.
- Actual: `written: ["stock profiles","printer profiles","cutter profile"]`.
- Root cause: `src/utils/profileBackup.js:242, 251, 258` do not check the save result. Also `BabinRentals-StickerApp.jsx:923-940` shows a toast for skipped manual labels, placement guides and job history, but none for skipped layout drafts or label styles (code read).
- Impact: a restore on a failing disk reports success for calibration, which decides print position.
- Regression test: `applyProfileBackup` with a failing save returns those three under `skipped`.
- Effort S. Confidence high.

### DKA-10 (P2, bug, known) Designer design is not kept across a restart on main
- Reproduce: `01` log: choose Square 40×40 and Yellow, quit, reopen. Size kept, colour back to default.
- Note: the harness step "pick item CAM-FX3-01" failed, so this is the design with no item picked.
- Root cause: `src/components/designer/DesignerView.jsx:168-225` holds the design in component state; only `designerTemplate` is persisted (`BabinRentals-StickerApp.jsx:300-303`).
- Effort S to M. Confidence high.

### DKA-11 (P2, release) Update path is switched off twice, and there is no tested upgrade
- Code read: `electron/updateGuards.cjs:8` and `electron/updater.cjs:158-161` both force the feed to "disabled" in a packaged build. `electron-updater` and its dependencies still ship in the installer. `electron/releaseManifest.cjs` and `verifiedReleaseDelivery.cjs` are imported only by tests.
- Impact: every upgrade is a manual reinstall of an unsigned installer. Keeping data across reinstall rests on `deleteAppDataOnUninstall: false` and has no recorded test.
- Proposed fix: either finish and approve the signed path, or remove the unused code from the package and document the manual upgrade with a backup step.
- Effort L (signed path) or S (remove). Confidence high.

### DKA-12 (P2, reliability, hypothesis) Save is not flushed to disk, and `.bak` is one unchecked generation
- Code read: `electron/fileStore.cjs:139-156` writes the temp file and renames it with no `fsync`; line 146 copies the current file over `.bak` without checking that it parses.
- Impact (hypothesis; power-cut not tested): a power cut can leave a zero-length file; if the main file is damaged outside the app while it runs, the next save copies the damage over the only backup.
- Proposed fix: `fsync` the temp file before rename; validate before copying to `.bak`; keep a few dated generations.
- Regression test: store test that a corrupt main file is never copied over a good `.bak`.
- Effort S. Confidence medium.

### DKA-13 (P2, CI) CI gaps
- `ci.yml:619-621`: "Full CI (dedicated macOS ARM64)" runs only for pull request 64; skipped on every other run.
- `playwright.config.js`: `retries: 1` in CI, so a test that fails once and passes once is green.
- Actions are pinned by tag (`actions/checkout@v7`, `setup-node@v7`, `upload-artifact@v7`), not by commit.
- `skin-evidence` is uploaded on every Windows run at about 16 MB (38 artifacts stored); after `81448a2` its upload and the coverage upload are `continue-on-error`, so a full store passes the check and the evidence is simply absent.
- Windows packaging is a manual workflow; main `f621d49` has no packaging run.
- Good: `permissions: contents: read` everywhere, no secrets referenced, no publish job, fork PRs go to hosted runners. Runners: BABIN-MAC-FULL-CI online, BABIN-WIN-STICKER online, Babins-Mac-mini offline.
- Effort S each. Confidence high.

### DKA-14 (P3, security) Plain `http:` and credentialed links are handed to the system browser
- `04`: `http://example.com/` and `https://user:pw@example.com/` reached `shell.openExternal`. Root cause `electron/ipcGuards.cjs:133-135`. Fix: `https:` only, reject userinfo. Effort S. Confidence high.

### DKA-15 (P3, bug) Storage read with a prototype key name
- `03`: `storage.get('constructor')` throws; `get('__proto__')` returns `{}`; `set('__proto__', …)` writes an own key to the file. Root cause `electron/main.cjs:109` (`data[key]`). Fix: `Object.hasOwn`. Effort S. Confidence high.

### DKA-16 (P3, maintainability) Large files and scattered state ownership
- Largest files: `PrintView.jsx` 2,344 lines, `LibraryView.jsx` 1,964, `DesignerView.jsx` 1,702, root component 1,172, `ProductionWorkspace.jsx` 1,063, `jobHistory.js` 1,020.
- State lives in the root component (items, queue, settings, theme, drafts) and in 15 other files that call the store directly; five more keys are localStorage-only, with three naming schemes (`babin_…`, `bsa.ui.…`).
- Nine layout or geometry modules in `src/utils` (`jobPlanner`, `sheetPacking`, `smartStickerLayout`, `layoutArtwork`, `layoutDraft`, `layoutLibrary`, `libraryLayout`, `codeGeometry`, `legacyGeometryReference`); overlap was not analysed.
- Dead or orphan code (sample): `STORE_KEYS.libraryBulkTemplates` and `libraryRowTemplateChoice` have no user; `NAV_COLLAPSED_KEY` is declared twice with different values (`AppShell.jsx:20`, `navCollapse.js:4`); `withErrorBoundary`, `isAllowedTestFeedUrl` and `verifyOrRecoverStorageOnStartup` have no caller outside their own file; in PR #92 `pushRollingSnapshot` has no caller in `src/` or the root component.
- Effort L. Confidence medium.

### DKA-17 (P3, polish) Raw system error text in the save banner
- `02` F4: banner shows "EPERM: operation not permitted, copyfile 'C:\…'". The first failed save also copies the read-only flag to `.bak`, so the reported step changes from `rename` to `copyfile`. Fix: plain message plus "details". Effort S.

### DKA-18 (P2, dependencies) Dependency state
- `npm audit`: 12 moderate. Runtime (ships in the app): `electron-updater` 6.8.11 through `semver` (ReDoS), 2 entries. Build-only: `electron-builder`, `app-builder-lib`, `dmg-builder`, `@electron/asar`, `@electron/universal`, `electron-winstaller`, `electron-builder-squirrel-windows`, `glob`, `rimraf`, `temp`. npm's offered fixes are downgrades (semver-major).
- The updater is disabled, so the runtime advisory is not reachable from a feed today (code read).
- Majors behind: `vite` 7.3.8 vs 8.4.4, `eslint` 9 vs 10, `@vitejs/plugin-react` 5 vs 6. `electron` 45.7.0 and `react` 19.3.1 are not flagged by `npm outdated`.
- Supply chain: `xlsx` 0.20.3 comes from `cdn.sheetjs.com`, not the npm registry; the lockfile pins its integrity hash. The repository has no licence set; dependency licences sampled are MIT or Apache-2.0.
- Bundle: index chunk 1,301,703 bytes in the installed build, 1,432,920 bytes on main, against a 1,536,000-byte budget (93%). PR #92 local build: 1,152,368 bytes plus split chunks.
- Effort S to M. Confidence high.

### DKA-19 (P2, maintainability) Test blind spots
- 162 unit files, 32 browser spec files with 200 `test(` calls (static count). No skipped or `.only` tests found.
- No test file names `useJobHistory.js`, `useDesktopUpdater.js`, `ErrorBoundary.jsx`, `DesignerLayerEditor.jsx`, `RackShelfBulkPanel.jsx`, `AdjustableImportTable.jsx`, `CutterMarks.jsx` (name search only; indirect coverage not measured).
- Coverage counts `src/**/*.{js,jsx}` only, so `tokens.ts`, `printUtils.ts` and `calibration.ts` are outside the 50/50/40 floors (`vite.config.js`).
- `electron/main.cjs` wiring is exercised only by the CI smoke scripts; none of the failure cases C16 to C23 has an automated Electron test.
- Async hazards: fire-and-forget saves at `BabinRentals-StickerApp.jsx:276-312` (the main process serialises them); `.then` with no `.catch` at `CalibrationPanel.jsx:172`, `CutterCalibration.jsx:118`, `LibraryView.jsx:524`, `SheetReuseEditor.jsx:175`, `SettingsModal.jsx:143`; unowned timers at `QrSettingsPanel.jsx:125` and `LibraryView.jsx:813` can set state after unmount. No `unhandledrejection` handler in the renderer and no `uncaughtException` or `render-process-gone` handler in the main process.
- Effort M. Confidence medium.

### DKA-20 (P3, reliability) Logo upload has no size or type check
- `SettingsModal.jsx:160-169` reads any chosen file as a data URL. The logo is then written in every save and repeated in each label of the print document. Measured fine at 2 MB (C24); larger was not run. Fix: cap size, re-encode. Effort S.

### DKA-21 (P3, security) Dev server listens on all interfaces
- `vite.config.js`: `host: "0.0.0.0"`, `allowedHosts: true`. `npm run dev` overrides the host to 127.0.0.1, but a bare `npx vite` does not. Effort S.

### DKA-22 (P3, privacy) Copies of the data accumulate
- On disk per profile: `app-storage.json`, `app-storage.bak.json`, every `app-storage.corrupt-*.json` (never pruned), the pre-restore snapshot (a second full copy of items, queue, settings and logo inside the save file), and a localStorage copy of each key. All plain text. Real profile today: `app-storage.json` 241,252 bytes, `.bak` 240,752 bytes (names and sizes only).
- No telemetry, no crash reporter, no log file. Clipboard writes are user-triggered (`QrSettingsPanel.jsx:123`, `QrScanModal.jsx:162`).
- Proposed fix: prune corrupt copies after N; document what a backup file contains (business phone, item list, logo).

### DKA-23 (P2, backup) Some saved data is outside backups and the safety snapshot
- Code read: `babin_sticker_saved_sheets` (`SheetReuseEditor.jsx:9`) is saved but not exported. The pre-restore snapshot (`backupUtils.js:124-135`, `profileBackup.js:21-29`) leaves out job history and placement guides, so "Roll Back" cannot undo a merge into those. UI preferences are localStorage-only.
- Effort S. Confidence high (code); not run in the UI.

### DKA-24 (IDEA) One "data health" screen
- Show data folder path, file size, last save, last recovery, number of corrupt copies, with "export backup" and "open folder". It would close DKA-03, DKA-04 and DKA-07 for the operator.

## 4. Release-readiness statement

| Area | Evidence that exists | Evidence that does not exist |
|---|---|---|
| Windows installer | "Build Windows App" workflow succeeded on branch tips, latest `fa275c7` (2026-12-15). `docs/WINDOWS-INSTALL.md` build and checksum steps. An installed 0.1.0 build exists on this machine and its `electron/` files match `f621d49`. | No run on `f621d49`. No signature (stated unsigned). No release, tag or published checksum. Install, first-run and uninstall checklist unticked. NOT RUN here. |
| macOS build | "Build Mac App" workflow succeeded on `fa275c7`; Mac browser acceptance passed on `f621d49`. | No Developer ID signing or notarization. No Mac packaging run on `f621d49`. NOT RUN here. |
| Upgrade | Code: `deleteAppDataOnUninstall: false`; updater pre-update backup logic with unit tests. | In-app update is disabled; no upgrade from one installed version to the next was found recorded or run. NOT RUN. |
| Rollback | `.bak` and corrupt-copy handling observed in isolated Electron (C16 to C18). `docs/MAC-INSTALL.md` describes copying the data folder. | No test of installing an older build over newer data; no version field to detect it (DKA-08). NOT RUN. |
| Physical print | `docs/PHYSICAL-ACCEPTANCE-CHECKLIST.md` defines 8 checks. | The checklist approval line is blank; issue #36 ST-R03 boxes unchecked. NOT RUN. |

Statement: the desktop shell on `f621d49` passed the isolation, IPC, injection and save-failure checks listed as PASS above. It is not release-ready as a distributed product: no signed, versioned, traceable installer exists, upgrade and rollback are untested, and the release gate in issue #36 is open.

## 5. Not covered, and why

- Installer, uninstaller, installed `.exe`, real profile contents: forbidden by the safety rules.
- macOS anything: no Mac in this session.
- Real update feed, real external links, any live network: forbidden; `shell.openExternal` was replaced by a recorder inside the isolated instance.
- UI-driven backup export and restore, and UI-driven restart checks for job history, styles, calibration, media profiles, placement guides, layout drafts: the export uses a native dialog; the rest was limited by time. File-layer checks stand in (C25, C26).
- Power-cut and disk-full behaviour: not simulated (DKA-12 is a hypothesis).
- A value just under 50 MB, a logo larger than 2 MB, more than 5,000 items: not run.
- PR #92: only the `electron/` diff, bundle sizes of the local `d60d2e2` build and the GitHub check list were examined. GitHub's head is `3157a7d` (a merge of main), which was not checked out.
- Whether `window.open('javascript:…')` runs its script: it returned a window (`04`); the effect was not measured. It needs script in the trusted page already.
- Full dead-code and duplication analysis, coverage run, full unit and browser suites: sampled only; 6 unit files (65 tests) were run.
- Licence review beyond a sample of eight packages.
